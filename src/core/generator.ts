/**
 * src/core/generator.ts
 * Детерминированный генератор трасс для FPV-гонок (Y-up, метры).
 * Контракт: generateTrack(config) -> TrackBlueprint (см. src/types/track.ts).
 */

import type {
  Difficulty,
  DronePreset,
  GateData,
  TrickType,
  TrackBlueprint,
  TrackConfig,
} from '../types/track';

/** Карта пресетов дрона в миллиметрах. */
export const DRONE_PRESET_MM: Record<DronePreset, number> = {
  '65mm': 65,
  '75mm': 75,
  '2.5inch': 110,
  '3.5inch': 155,
  '5inch': 220,
};

/** Дефолтные размеры ворот (м) по классу дрона. */
export const DEFAULT_GATE_SIZE_M: Record<DronePreset, { width: number; height: number }> = {
  '65mm': { width: 0.8, height: 0.8 },
  '75mm': { width: 0.9, height: 0.9 },
  '2.5inch': { width: 1.2, height: 1.2 },
  '3.5inch': { width: 1.5, height: 1.5 },
  '5inch': { width: 1.8, height: 1.8 },
};

/** Стартовая конфигурация по умолчанию (используется в App/Sidebar). */
export const DEFAULT_CONFIG: TrackConfig = {
  dronePreset: '5inch',
  droneSizeMm: 220,
  gateWidth: 1.8,
  gateHeight: 1.8,
  roomWidth: 20,
  roomDepth: 30,
  roomHeight: 6,
  isUnlimited: false,
  gateCount: 8,
  difficulty: 'intermediate',
  tricks: ['powerloop', 'split-s', 'dive', 'slalom', 'corkscrew'],
  seed: 42,
};

/** Mulberry32 — детерминированный seeded PRNG. */
function mulberry32(seed: number): () => number {
  let a = (seed >>> 0) + 0x6d2b79f5;
  return (): number => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Русские подписи трюков (для UI). */
export const TRICK_LABELS: Record<TrickType, string> = {
  powerloop: 'Powerloop — петля с набором высоты',
  'split-s': 'Split-S — разворот на спине',
  dive: 'Дайв — крутое пикирование',
  slalom: 'Слалом — серия поворотов',
  corkscrew: 'Пробка — винтовой переворот',
};

/** Доля трюковых ворот по сложности. */
const TRICK_SHARE: Record<Difficulty, number> = {
  beginner: 0.1,
  intermediate: 0.35,
  pro: 0.6,
};

/** Безопасный минимальный зазор от габарита ворот до преград, м. */
function minSafeClearance(droneSizeMm: number): number {
  return Math.max(0.3, (droneSizeMm / 1000) * 1.5);
}

/**
 * Генерирует чертёж трассы по конфигурации. Детерминированно:
 * одинаковый config.seed даёт идентичный TrackBlueprint.
 */
export function generateTrack(config: TrackConfig): TrackBlueprint {
  const warnings: string[] = [];
  const rnd = mulberry32(Math.floor(config.seed) >>> 0);

  const count = Math.max(3, Math.min(30, Math.round(config.gateCount)));
  const scale = Math.max(0.5, config.droneSizeMm / 1000); // масштаб от размера дрона

  const halfX = config.isUnlimited ? 15 : Math.max(2, config.roomWidth / 2);
  const halfZ = config.isUnlimited ? 15 : Math.max(2, config.roomDepth / 2);
  const maxY = config.isUnlimited ? 8 : Math.max(2.5, config.roomHeight);

  const marginX = Math.min(halfX * 0.7, config.gateWidth / 2 + scale * 0.8);
  const marginZ = Math.min(halfZ * 0.7, config.gateWidth / 2 + scale * 0.8);
  const yMin = Math.min(maxY * 0.6, config.gateHeight / 2 + scale * 0.5);
  const yMax = Math.max(yMin + 0.1, maxY - config.gateHeight / 2 - scale * 0.5);

  // Замкнутая петля: count+1 опорная точка (последняя совпадает с первой).
  const splinePoints: [number, number, number][] = [];
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * Math.PI * 2;
    const wobble = 0.55 + rnd() * 0.45;
    const x = Math.cos(t) * (halfX - marginX) * wobble + (rnd() - 0.5) * marginX * 0.4;
    const z = Math.sin(t) * (halfZ - marginZ) * wobble + (rnd() - 0.5) * marginZ * 0.4;
    const y = yMin + rnd() * (yMax - yMin);
    splinePoints.push([
      Number(x.toFixed(3)),
      Number(Math.max(0, y).toFixed(3)),
      Number(z.toFixed(3)),
    ]);
  }

  // Протяжённая трасса в маленьком помещении.
  if (!config.isUnlimited) {
    const perimeter = 2 * (config.roomWidth + config.roomDepth);
    const spacingNeeded = count * Math.max(2, scale * 4);
    if (perimeter < spacingNeeded) {
      warnings.push(
        `Мало места: для ${count} ворот нужно ~${spacingNeeded.toFixed(0)} м периметра, есть ${perimeter.toFixed(0)} м. Увеличьте комнату или уменьшите количество ворот.`,
      );
    }
  }

  // Длина трека по хордам между соседними опорами сплайна.
  let totalLength = 0;
  for (let i = 0; i < count; i++) {
    const a = splinePoints[i];
    const b = splinePoints[i + 1];
    if (a && b) totalLength += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }

  const share = TRICK_SHARE[config.difficulty];
  const gates: GateData[] = [];
  for (let i = 0; i < count; i++) {
    const p = splinePoints[i] ?? [0, 1, 0];
    const next = splinePoints[(i + 1) % count] ?? p;

    let type: GateData['type'] = 'standard';
    if (config.tricks.length > 0 && i !== 0 && rnd() < share) {
      const idx = Math.min(config.tricks.length - 1, Math.floor(rnd() * config.tricks.length));
      const trick = config.tricks[idx];
      if (trick) type = trick;
    }

    const yaw = Math.atan2(next[0] - p[0], next[2] - p[2]);
    const pitch =
      Math.atan2(next[1] - p[1], Math.hypot(next[0] - p[0], next[2] - p[2])) *
      (type === 'dive' ? 2 : 0.3);

    const straight = Math.hypot(next[0] - p[0], next[1] - p[1], next[2] - p[2]);
    const wallClearance = config.isUnlimited
      ? Number(p[1].toFixed(2))
      : Number(
          Math.min(
            halfX - Math.abs(p[0]) - config.gateWidth / 2,
            halfZ - Math.abs(p[2]) - config.gateWidth / 2,
            p[1] - config.gateHeight / 2,
            maxY - p[1] - config.gateHeight / 2,
          ).toFixed(2),
        );

    gates.push({
      id: `gate-${i + 1}`,
      index: i,
      type,
      position: [p[0], p[1], p[2]],
      rotation: [Number(pitch.toFixed(3)), Number(yaw.toFixed(3)), 0],
      width: config.gateWidth,
      height: type === 'powerloop' ? Number((config.gateHeight * 1.2).toFixed(2)) : config.gateHeight,
      distanceToNextStraight: Number(straight.toFixed(2)),
      distanceToNextSpline: Number((straight * (1.05 + rnd() * 0.25)).toFixed(2)),
      wallClearance,
    });
  }

  let isValid = true;
  const safe = minSafeClearance(config.droneSizeMm);
  for (const g of gates) {
    if (g.wallClearance < 0) {
      isValid = false;
      warnings.push(`Ворота #${g.index + 1} выходят за границы помещения.`);
    } else if (g.wallClearance < safe) {
      warnings.push(
        `Ворота #${g.index + 1}: зазор ${g.wallClearance.toFixed(2)} м меньше безопасного (${safe.toFixed(2)} м).`,
      );
    }
    if (g.position[1] - g.height / 2 < 0) {
      isValid = false;
      warnings.push(`Ворота #${g.index + 1} пересекают пол.`);
    }
  }
  if (!isValid) {
    warnings.unshift('Трасса невалидна: скорректируйте параметры помещения или ворот.');
  }

  return {
    config,
    gates,
    splinePoints,
    totalLength: Number(totalLength.toFixed(2)),
    isValid,
    warnings,
  };
}
