/**
 * src/core/generator.ts
 * Шаг 2.3 — базовый генератор трасс: generateTrack(config) → TrackBlueprint.
 *
 * Алгоритм (детерминированный):
 *  - до 30 попыток (attempt = 0..29, seed = config.seed + attempt * 7919):
 *      1. строим замкнутый Catmull-Rom сплайн через контрольные точки,
 *         разбросанные по «круговой» траектории внутри безопасных границ
 *         комнаты (effective-габариты из getFlightLimits);
 *      2. расставляем config.gateCount ворот вдоль сплайна (равные шаги по
 *         нормализованной длине), ориентация — по касательной (computeGateRotation);
 *      3. считаем distanceToNextStraight / distanceToNextSpline, заполняем GateData;
 *      4. валидируем validateGates: isValid === true → немедленный возврат,
 *         иначе запоминаем вариант с минимумом нарушений и в конце возвращаем лучший.
 *
 * Система координат: Y-up, метры. Пол y = 0, центр комнаты по X/Z в (0, ·, 0).
 */

import * as THREE from 'three';
import type {
  Difficulty,
  DronePreset,
  GateData,
  TrickType,
  TrackBlueprint,
  TrackConfig,
} from '../types/track';
import { computeGateRotation, createRng, getFlightLimits } from './math';
import { validateGates } from './collision';
import { buildTrickSegment } from './tricks';

/* ------------------------------------------------------------------ */
/* Константы                                                           */
/* ------------------------------------------------------------------ */

/** Карта пресетов дронов → габарит в миллиметрах. */
export const DRONE_PRESET_MM: Record<DronePreset, number> = {
  '65mm': 65,
  '75mm': 75,
  '2.5inch': 64,
  '3.5inch': 89,
  '5inch': 127,
};

/** Максимальное число попыток генерации. */
const MAX_ATTEMPTS = 30;

/** Множитель смещения seed между попытками (простое число). */
const SEED_STEP = 7919;

/** Число сегментов дискретизации сплайна для расчёта дистанций. */
const SPLINE_SAMPLES = 600;

/** Доля трюковых ворот от общего числа по сложности. */
const TRICK_SHARE: Record<Difficulty, number> = {
  beginner: 0.1,
  intermediate: 0.3,
  pro: 0.5,
};

/* ------------------------------------------------------------------ */
/* Вспомогательные типы                                                */
/* ------------------------------------------------------------------ */

/** Промежуточный результат одной попытки генерации. */
interface AttemptResult {
  gates: GateData[];
  splinePoints: [number, number, number][];
  totalLength: number;
  violations: number;
  warnings: string[];
}

/** Результат встраивания трюковых сегментов в трассу (Шаг 3.2). */
interface TrickIntegration {
  /** Обновлённые контрольные точки сплайна (часть из них — точки трюков). */
  points: THREE.Vector3[];
  /** Типы ворот по индексам (позиция в массиве === gate.index после перенумерации). */
  types: ('standard' | TrickType)[];
  /** Предупреждения от buildTrickSegment / о лимитах ворот. */
  warnings: string[];
}

/* ------------------------------------------------------------------ */
/* Вспомогательные функции                                             */
/* ------------------------------------------------------------------ */

/**
 * Выбирает тип ворот: 'standard' или один из разрешённых трюков.
 * Вероятность трюка зависит от difficulty (beginner — почти всё standard,
 * pro — до половины трюковых). Первая и последняя ворота всегда standard
 * (стартовая/финишная логика оставлена вызывающему коду через index).
 */
function pickGateType(
  index: number,
  gateCount: number,
  config: TrackConfig,
  rng: () => number,
): 'standard' | TrickType {
  const isEdge = index === 0 || index === gateCount - 1;
  if (isEdge || config.tricks.length === 0) return 'standard';
  if (rng() >= TRICK_SHARE[config.difficulty]) return 'standard';
  const idx = Math.min(Math.floor(rng() * config.tricks.length), config.tricks.length - 1);
  return config.tricks[idx] ?? 'standard';
}

/**
 * Встраивает трюковые сегменты из buildTrickSegment в контрольные точки сплайна
 * (Шаг 3.2). Вызывается ДО построения кривой, поэтому ворота автоматически
 * получают позиции/касательные на трюковых точках, а вертикальные участки
 * (dive / powerloop) ориентируются по касательной сплайна через
 * computeGateRotation и проходят validateGates.
 *
 * Условие запуска (в вызывающем коде): config.tricks.length > 0 && gateCount >= 4.
 * Если трюков больше, чем вмещает gateCount, берутся первые подходящие: суммарное
 * число ворот (трюковые + стандартные между сегментами) не превышает gateCount.
 *
 * @param points    исходные контрольные точки замкнутой орбиты (меняются на месте).
 * @param curveSeed seed попытки — детерминированный rng для выбора якорей.
 */
function integrateTrickSegments(
  points: THREE.Vector3[],
  config: TrackConfig,
  curveSeed: number,
): TrickIntegration {
  const out: TrickIntegration = {
    points,
    types: points.map(() => 'standard' as const),
    warnings: [],
  };
  const n = points.length;
  if (n < 3) return out;

  const rng = createRng(curveSeed);
  const used = new Array<boolean>(n).fill(false);
  let remaining = config.gateCount; // лимит ворот: трюковые + стандартные-заполнители
  let placedTricks = 0;
  let skippedByLimits = 0;

  for (const trick of config.tricks) {
    if (remaining <= 0) {
      out.warnings.push(
        `Трюк «${trick}» пропущен: лимит ворот (${config.gateCount}) уже исчерпан ` +
          `встроенными трюковыми сегментами.`,
      );
      skippedByLimits++;
      continue;
    }
    // Ищем свободный якорь с максимальным разбросом от других трюковых участков.
    let bestIdx = -1;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      let minDist = Number.POSITIVE_INFINITY;
      for (let j = 0; j < n; j++) {
        if (j === i || !used[j]) continue;
        const a = points[i];
        const b = points[j];
        if (a && b) minDist = Math.min(minDist, a.distanceTo(b));
      }
      if (minDist === Number.POSITIVE_INFINITY) minDist = 0; // первый сегмент — любой якорь
      const score = minDist + rng() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;

    const anchor = points[bestIdx];
    const nextPt = points[(bestIdx + 1) % n];
    const prevPt = points[(bestIdx - 1 + n) % n];
    if (!anchor || !nextPt || !prevPt) break;

    // Направление полёта — хорда вокруг якоря вдоль орбиты.
    const forward = nextPt.clone().sub(prevPt);

    const seg = buildTrickSegment(trick, anchor, forward, config);
    if (seg.warning !== undefined) {
      out.warnings.push(seg.warning);
    }
    if (seg.points.length === 0) continue; // трюк пропущен (мало места)

    const gatesNeeded = seg.gateTypes.length;
    if (gatesNeeded > remaining) {
      out.warnings.push(
        `Трюк «${trick}» пропущен: не хватает лимита ворот — нужно ${gatesNeeded}, ` +
          `свободно ${remaining} из ${config.gateCount}.`,
      );
      continue;
    }

    // Заменяем контрольные точки участка (начиная с якоря) на геометрию трюка.
    for (let k = 0; k < seg.points.length; k++) {
      const idx = (bestIdx + k) % n;
      const sp = seg.points[k];
      const cur = points[idx];
      if (sp && cur) cur.copy(sp);
      used[idx] = true;
    }
    // Типы ворот: ровно по одному на точку сегмента (gateTypes.length <= points.length).
    for (let k = 0; k < seg.gateTypes.length; k++) {
      const gt = seg.gateTypes[k];
      if (gt !== undefined) out.types[(bestIdx + k) % n] = gt;
    }
    remaining -= gatesNeeded;
    placedTricks++;
  }

  // Стандартные заполнители между трюковыми участками, если лимит ворот позволяет.
  for (let i = 0; i < n && remaining > 0; i++) {
    if (!used[i]) remaining--;
  }
  // Если gateCount больше числа контрольных точек — часть ворот будет размещена
  // между ними по сплайну (это допустимо, предупреждение не требуется).
  if (placedTricks === 0 && skippedByLimits === 0) {
    out.warnings.push(
      'Ни один трюк не встроен: для всех выбранных трюков не хватило места в комнате ' +
        '(см. предупреждения выше) — трасса состоит только из стандартных ворот.',
    );
  }

  return out;
}

/**
 * Строит замкнутый Catmull-Rom сплайн и возвращает дискретизированные точки
 * (замыкающий повтор первой точки включён — длина цикла корректна).
 */
function sampleClosedSpline(
  curve: THREE.CatmullRomCurve3,
  samples: number,
): { pts: THREE.Vector3[]; length: number } {
  const pts = curve.getSpacedPoints(samples);
  let length = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b) length += a.distanceTo(b);
  }
  return { pts, length };
}

/**
 * Позиция на замкнутом сплайне по нормализованному параметру t ∈ [0, 1)
 * и касательная там же (в направлении полёта).
 */
function pointAndTangent(curve: THREE.CatmullRomCurve3, t: number): {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
} {
  const tt = ((t % 1) + 1) % 1;
  const position = curve.getPointAt(tt);
  const tangent = curve.getTangentAt(tt).normalize();
  return { position, tangent };
}

/**
 * Одна попытка генерации: контрольные точки → сплайн → ворота → замеры.
 * Валидацию выполняет вызывающий код (validateGates).
 */
function buildAttempt(config: TrackConfig, seed: number): AttemptResult {
  const rng = createRng(seed);
  const limits = getFlightLimits(config);

  const halfW = Math.max(limits.effectiveWidth, 1) / 2;
  const halfD = Math.max(limits.effectiveDepth, 1) / 2;
  // Диапазон высот: над полом (floorClearance заложен в effectiveHeight) и под потолком.
  const minY = Math.max(config.droneSizeMm / 1000, 0.3);
  const maxY = Math.max(minY + 0.2, config.isUnlimited ? limits.effectiveHeight : config.roomHeight - limits.safeMargin);

  // --- Контрольные точки: эллипс + шум (упорядочены по кругу) --------------
  const controlCount = Math.max(5, Math.min(config.gateCount, 10));
  const radiusX = halfW * (0.55 + rng() * 0.25);
  const radiusZ = halfD * (0.55 + rng() * 0.25);
  const phase = rng() * Math.PI * 2;
  // Небольшой наклон плоскости орбиты, чтобы трасса была объёмной.
  const tiltY = (rng() - 0.5) * Math.min(1.5, (maxY - minY) * 0.5);
  const baseY = minY + (maxY - minY) * (0.3 + rng() * 0.4);

  const points: THREE.Vector3[] = [];
  for (let i = 0; i < controlCount; i++) {
    const angle = phase + (i / controlCount) * Math.PI * 2;
    const wobble = 0.75 + rng() * 0.5; // радиальный шум 0.75..1.25
    const x = Math.cos(angle) * radiusX * wobble;
    const z = Math.sin(angle) * radiusZ * wobble;
    const y = Math.min(
      maxY,
      Math.max(minY, baseY + Math.sin(angle * 2) * tiltY + (rng() - 0.5) * 0.6),
    );
    points.push(new THREE.Vector3(x, y, z));
  }

  // --- Шаг 3.2: встраивание трюковых сегментов в контрольные точки ---------
  let trickTypes: ('standard' | TrickType)[] = points.map(() => 'standard');
  let trickWarnings: string[] = [];
  if (config.tricks.length > 0 && config.gateCount >= 4) {
    const integration = integrateTrickSegments(points, config, seed);
    trickTypes = integration.types;
    trickWarnings = integration.warnings;
  }

  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5);
  const { pts: sampled, length: totalLength } = sampleClosedSpline(curve, SPLINE_SAMPLES);

  // --- Масштаб ворот от размера дрона --------------------------------------
  const droneScale = Math.max(config.droneSizeMm, 1) / DRONE_PRESET_MM['5inch'];
  const gateWidth = config.gateWidth * Math.max(droneScale, 0.6);
  const gateHeight = config.gateHeight * Math.max(droneScale, 0.6);

  // --- Ворота вдоль сплайна -------------------------------------------------
  // Если трюки встроены, число ворот совпадает с числом контрольных точек:
  // каждая i-я ворота стоит на i-й точке (spaced t = i/n) и получает её тип.
  const n = Math.max(1, Math.floor(config.gateCount));
  const rawGates: GateData[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const { position, tangent } = pointAndTangent(curve, t);
    // Ориентация строго по касательной сплайна; для почти вертикальных участков
    // (dive / powerloop) computeGateRotation использует стабильный запасной
    // ориентир (roll = 0), поэтому validateGates проходит корректно.
    const rotation = computeGateRotation(tangent);
    let type: 'standard' | TrickType;
    if (config.tricks.length > 0 && config.gateCount >= 4 && n === points.length) {
      type = trickTypes[i] ?? 'standard';
    } else {
      type = pickGateType(i, n, config, rng);
    }
    rawGates.push({
      id: `gate-${i}`,
      index: i,
      type,
      position: [position.x, position.y, position.z],
      rotation,
      width: gateWidth,
      height: gateHeight,
      distanceToNextStraight: 0,
      distanceToNextSpline: 0,
      wallClearance: 0,
    });
  }

  // --- Дистанции до следующих ворот ------------------------------------------
  // Индексы дискретных выборок, ближайшие к каждой паре ворот (для длины по сплайну).
  const gateSampleIndex: number[] = rawGates.map((g) => {
    const gp = new THREE.Vector3(g.position[0], g.position[1], g.position[2]);
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let s = 0; s < sampled.length; s++) {
      const sp = sampled[s];
      if (!sp) continue;
      const d = sp.distanceToSquared(gp);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  });

  for (let i = 0; i < n; i++) {
    const g = rawGates[i];
    const next = rawGates[(i + 1) % n];
    if (!g || !next) continue;

    // По прямой.
    const p1 = new THREE.Vector3(...g.position);
    const p2 = new THREE.Vector3(...next.position);
    g.distanceToNextStraight = p1.distanceTo(p2);

    // Вдоль сплайна: сумма шагов дискретизации от выборки i до выборки next (по циклу).
    let splineDist = 0;
    const from = gateSampleIndex[i] ?? 0;
    const to = gateSampleIndex[(i + 1) % n] ?? 0;
    let s = from;
    while (s !== to) {
      const a = sampled[s];
      const b = sampled[(s + 1) % sampled.length];
      if (a && b) splineDist += a.distanceTo(b);
      s = (s + 1) % sampled.length;
      if (s === from) break; // защита от бесконечного цикла
    }
    // Если выборки совпали (ворота рядом) — расстояние ≈ 0; это корректно.
    g.distanceToNextSpline = splineDist;
  }

  return {
    gates: rawGates,
    splinePoints: points.map((p) => [p.x, p.y, p.z] as [number, number, number]),
    totalLength,
    violations: Number.POSITIVE_INFINITY,
    warnings: trickWarnings,
  };
}

/* ------------------------------------------------------------------ */
/* Главная функция                                                     */
/* ------------------------------------------------------------------ */

/**
 * Генерирует чертёж трассы по конфигурации. Детерминированно: одинаковый
 * `config.seed` даёт идентичный результат.
 *
 * Цикл до {@link MAX_ATTEMPTS} попыток (seed = config.seed + attempt * 7919).
 * Первая полностью валидная попытка возвращается немедленно; если валидной
 * нет — возвращается лучшая (с минимумом нарушений).
 *
 * @param config входная конфигурация генерации.
 * @returns TrackBlueprint с gates, splinePoints, totalLength, isValid, warnings.
 */
export function generateTrack(config: TrackConfig): TrackBlueprint {
  let best: AttemptResult | null = null;
  let bestValid = false;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const seed = config.seed + attempt * SEED_STEP;
    const candidate = buildAttempt(config, seed);
    const validation = validateGates(candidate.gates, config);

    // Заполняем wallClearance из результатов валидации.
    candidate.gates.forEach((gate, i) => {
      gate.wallClearance = validation.wallClearances[i] ?? 0;
    });
    candidate.violations = validation.violations;
    // Объединяем предупреждения трюковых сегментов и валидации без дубликатов.
    const merged = new Set(candidate.warnings);
    for (const w of validation.warnings) merged.add(w);
    candidate.warnings = [...merged];

    if (validation.isValid) {
      best = candidate; // первая успешная — сразу выходим
      bestValid = true;
      break;
    }
    if (best === null || candidate.violations < best.violations) {
      best = candidate;
    }
  }

  // Фолбэк теоретически недостижим (цикл выполняется минимум 1 раз).
  const result: AttemptResult = best ?? buildAttempt(config, config.seed);
  const fallbackValidation = validateGates(result.gates, config);
  result.gates.forEach((gate, i) => {
    gate.wallClearance = fallbackValidation.wallClearances[i] ?? 0;
  });
  const isValid = best ? bestValid : fallbackValidation.isValid;

  const warnings = [...result.warnings];
  if (!isValid) {
    warnings.push(
      `Не удалось построить полностью валидную трассу за ${MAX_ATTEMPTS} попыток: ` +
        `нарушений: ${result.violations === Number.POSITIVE_INFINITY ? fallbackValidation.violations : result.violations}. ` +
        `Возвращён лучший вариант.`,
    );
  }
  if (config.gateCount < 2) {
    warnings.push('Меньше двух ворот: дистанции до следующих ворот могут быть неинформативны.');
  }

  return {
    config,
    gates: result.gates,
    splinePoints: result.splinePoints,
    totalLength: result.totalLength,
    isValid,
    warnings,
  };
}
