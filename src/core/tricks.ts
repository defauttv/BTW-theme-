/**
 * src/core/tricks.ts
 * Шаг 3.1 — генерация геометрии трюковых участков трассы.
 *
 * Экспортируется buildTrickSegment(trick, anchor, forward, config):
 * возвращает локальный набор из 2–4 опорных 3D-точек (мировые координаты, Y-up,
 * метры) и соответствующий список типов ворот для участка; если места в комнате
 * не хватает — пустой результат с понятным предупреждением на русском.
 *
 * Система координат: Y-up, метры (X — ширина, Y — высота от пола, Z — глубина).
 */

import * as THREE from 'three';
import type { TrackConfig, TrickType } from '../types/track';
import { getFlightLimits } from './math';

/** Результат построения трюкового участка. */
export interface TrickSegment {
  /** Опорные точки участка (2–4 шт.) в мировых координатах, м. Пусто, если трюк пропущен. */
  points: THREE.Vector3[];
  /** Типы ворот для каждой точки участка (длина === points.length). */
  gateTypes: TrickType[];
  /** Человекочитаемая причина пропуска трюка (если участок не построен). */
  warning?: string;
}

/** Минимальная высота потолка относительно высоты ворот для вертикальных трюков. */
const VERTICAL_TRICK_HEIGHT_FACTOR = 2.5;

/**
 * Строит трюковый участок трассы: 2–4 опорные точки + типы ворот.
 *
 * @param trick   тип трюковых ворот.
 * @param anchor  стартовая (центральный вход) точка участка в мировых координатах, м.
 * @param forward направление полёта на участке (нормируется внутри; вырожденный вектор
 *                заменяется на -Z с предупреждением).
 * @param config  конфигурация трассы (размеры комнаты, габариты ворот, дрон, сложность).
 * @returns `{ points, gateTypes }` либо `{ points: [], gateTypes: [], warning }`,
 *          если безопасного места для трюка не хватает.
 */
export function buildTrickSegment(
  trick: TrickType,
  anchor: THREE.Vector3,
  forward: THREE.Vector3,
  config: TrackConfig,
): TrickSegment {
  const empty = (warning: string): TrickSegment => ({ points: [], gateTypes: [], warning });

  /* ---------- базис участка ---------- */

  let warning: string | undefined;

  const dir = forward.clone();
  if (dir.lengthSq() < 1e-9) {
    dir.set(0, 0, -1);
    warning = 'Нулевой вектор направления: использовано запасное направление −Z.';
  }
  dir.normalize();

  // Горизонтальный перпендикуляр к направлению (вправо относительно полёта).
  const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 1e-8) {
    right.set(1, 0, 0);
  }
  right.normalize();

  /* ---------- лимиты и требования места ---------- */

  const limits = getFlightLimits(config);
  const gateH = Math.max(config.gateHeight, 0.1);
  const gateW = Math.max(config.gateWidth, 0.1);

  // Запас по горизонтали: половина ширины ворот + безопасный отступ.
  const halfGate = gateW / 2 + limits.safeMargin;

  const verticalTrick = trick === 'split-s' || trick === 'powerloop' || trick === 'dive';

  if (verticalTrick && limits.effectiveHeight < gateH * VERTICAL_TRICK_HEIGHT_FACTOR) {
    return empty(
      `Трюк «${trick}» пропущен: недостаточно высоты. Эффективная высота ` +
        `${limits.effectiveHeight.toFixed(2)} м меньше необходимых ` +
        `${(gateH * VERTICAL_TRICK_HEIGHT_FACTOR).toFixed(2)} м ` +
        `(высота ворот ${gateH.toFixed(2)} м × ${VERTICAL_TRICK_HEIGHT_FACTOR} с учётом ` +
        `отступа ${limits.safeMargin.toFixed(2)} м).`,
    );
  }

  // Требуемая горизонтальная протяжённость и размах участка по типу трюка.
  let needLength = 0;
  let needSpan = halfGate;
  switch (trick) {
    case 'split-s':
      needLength = limits.minTurnRadius * 2.5;
      needSpan = Math.max(halfGate, limits.minTurnRadius);
      break;
    case 'powerloop':
      needLength = limits.minTurnRadius * 2;
      needSpan = Math.max(halfGate, limits.minTurnRadius);
      break;
    case 'dive':
      needLength = limits.minTurnRadius * 1.5;
      needSpan = halfGate;
      break;
    case 'slalom':
      needLength = limits.minTurnRadius * 3;
      needSpan = halfGate + limits.minTurnRadius;
      break;
    case 'corkscrew':
      needLength = limits.minTurnRadius * 2.5;
      needSpan = Math.max(halfGate, limits.minTurnRadius);
      break;
  }

  const usableLength = Math.min(limits.effectiveWidth, limits.effectiveDepth);
  if (usableLength < needLength) {
    return empty(
      `Трюк «${trick}» пропущен: недостаточно площади. Доступная длина вдоль свободной ` +
        `зоны ${usableLength.toFixed(2)} м меньше необходимой ${needLength.toFixed(2)} м ` +
        `(effectiveWidth = ${limits.effectiveWidth.toFixed(2)} м, ` +
        `effectiveDepth = ${limits.effectiveDepth.toFixed(2)} м, ` +
        `отступ ${limits.safeMargin.toFixed(2)} м).`,
    );
  }
  if (Math.min(limits.effectiveWidth, limits.effectiveDepth) < needSpan * 2) {
    return empty(
      `Трюк «${trick}» пропущен: недостаточный размах участка. Нужно не менее ` +
        `${(needSpan * 2).toFixed(2)} м поперёк траектории (свороты/петля), ` +
        `доступно ${Math.min(limits.effectiveWidth, limits.effectiveDepth).toFixed(2)} м.`,
    );
  }

  /* ---------- геометрия участка по типу трюка ---------- */

  const ceiling = limits.effectiveHeight; // верхняя рабочая высота (потолок минус отступы)
  const floorY = Math.max(gateH / 2, (config.droneSizeMm / 1000) * 0.5 + 0.15);
  const step = needLength / 3; // шаг вдоль направления
  const clampY = (y: number): number =>
    Math.min(Math.max(y, floorY), Math.max(ceiling, floorY + gateH));

  const points: THREE.Vector3[] = [];
  const gateTypes: TrickType[] = [];

  switch (trick) {
    case 'split-s': {
      // Вход → верхняя точка (~75% высоты) → разворот 180° → нижняя точка строго под верхней.
      const topY = ceiling * 0.75;
      const bottomY = floorY + gateH / 2;
      const back = dir.clone().multiplyScalar(-1);
      points.push(anchor.clone());
      points.push(anchor.clone().addScaledVector(dir, step).setY(clampY(topY)));
      // Разворот на 180°: возврат назад по XZ на небольшую дистанцию.
      points.push(
        anchor.clone().addScaledVector(dir, step * 1.4).addScaledVector(back, step * 0.6)
          .setY(clampY((topY + bottomY) / 2)),
      );
      points.push(
        anchor.clone().addScaledVector(dir, step).addScaledVector(back, step * 0.9)
          .setY(clampY(bottomY)),
      );
      // Нижняя точка должна лежать строго под верхней по XZ.
      const top = points[1];
      const bottom = points[3];
      if (top && bottom) {
        bottom.x = top.x;
        bottom.z = top.z;
      }
      gateTypes.push('split-s', 'split-s');
      break;
    }
    case 'powerloop': {
      // Входные ворота внизу → высокая верхняя точка петли над ними по оси Y.
      const lowY = floorY + gateH / 2;
      const highY = clampY(ceiling * 0.9);
      points.push(anchor.clone().setY(lowY));
      points.push(
        anchor.clone().addScaledVector(dir, step).addScaledVector(right, step * 0.5)
          .setY(clampY((lowY + highY) / 2)),
      );
      points.push(anchor.clone().addScaledVector(dir, step * 1.6).setY(highY));
      gateTypes.push('powerloop', 'powerloop');
      break;
    }
    case 'dive': {
      // Набор высоты → почти вертикальный спуск вниз.
      const highY = clampY(ceiling * 0.85);
      const lowY = floorY + gateH / 2;
      points.push(anchor.clone().setY(clampY((highY + lowY) / 2)));
      points.push(anchor.clone().addScaledVector(dir, step).setY(highY));
      points.push(
        anchor.clone().addScaledVector(dir, step + (highY - lowY) * 0.25).setY(lowY),
      );
      gateTypes.push('dive', 'dive');
      break;
    }
    case 'slalom': {
      // Три точки со смещением влево-вправо перпендикулярно forward.
      const amp = Math.min(limits.minTurnRadius, needSpan);
      points.push(anchor.clone().addScaledVector(right, amp));
      points.push(anchor.clone().addScaledVector(dir, step).addScaledVector(right, -amp));
      points.push(anchor.clone().addScaledVector(dir, step * 2).addScaledVector(right, amp));
      gateTypes.push('slalom', 'slalom', 'slalom');
      break;
    }
    case 'corkscrew': {
      // Три точки по спирали с плавным подъёмом по оси Y.
      const radius = Math.min(limits.minTurnRadius, needSpan);
      const yStart = clampY(floorY + gateH / 2);
      const yEnd = clampY(ceiling * 0.7);
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        const p = anchor
          .clone()
          .addScaledVector(dir, step * i)
          .addScaledVector(right, Math.cos(angle) * radius)
          .setY(yStart + ((yEnd - yStart) * i) / 2);
        p.addScaledVector(
          new THREE.Vector3().crossVectors(right, dir).normalize(),
          Math.sin(angle) * radius * 0.5,
        );
        points.push(p);
      }
      gateTypes.push('corkscrew', 'corkscrew');
      break;
    }
  }

  /* ---------- сдвиг внутрь безопасной зоны комнаты ---------- */

  const limitX = Math.max(config.isUnlimited ? 1e9 : config.roomWidth / 2 - halfGate, 0);
  const limitZ = Math.max(config.isUnlimited ? 1e9 : config.roomDepth / 2 - halfGate, 0);
  for (const p of points) {
    p.x = Math.min(Math.max(p.x, -limitX), limitX);
    p.z = Math.min(Math.max(p.z, -limitZ), limitZ);
    p.y = clampY(p.y);
  }

  const result: TrickSegment = { points, gateTypes };
  if (warning !== undefined) {
    result.warning = warning;
  }
  return result;
}
