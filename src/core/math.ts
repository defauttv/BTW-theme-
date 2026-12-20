/**
 * src/core/math.ts
 * Шаг 2.1 — математические утилиты генератора трасс.
 *
 * Чистые функции без побочных эффектов:
 *  - createRng           — детерминированный PRNG (Mulberry32);
 *  - getFlightLimits     — лётные лимиты (радиус разворота, отступы, эффективные габариты);
 *  - computeGateRotation — углы Эйлера ворот по касательной к траектории (без roll);
 *  - getGateCorners      — мировые координаты 4 углов рамки ворот (Y-up).
 *
 * Система координат: Y-up, метры (X — ширина, Y — высота от пола, Z — глубина).
 */

import * as THREE from 'three';
import type { Difficulty, TrackConfig } from '../types/track';

/* ------------------------------------------------------------------ */
/* 1. Детерминированный PRNG (Mulberry32)                              */
/* ------------------------------------------------------------------ */

/**
 * Создаёт детерминированный генератор псевдослучайных чисел (алгоритм Mulberry32).
 * Один и тот же `seed` всегда даёт одну и ту же последовательность.
 * @returns функция, возвращающая следующее число в диапазоне [0, 1).
 */
export function createRng(seed: number): () => number {
  // Приводим seed к 32-битному беззнаковому целому.
  let a = seed >>> 0;
  return function mulberry32(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* 2. Лётные лимиты                                                    */
/* ------------------------------------------------------------------ */

/** Результат расчёта лётных ограничений для данной конфигурации. */
export interface FlightLimits {
  /** Минимальный радиус разворота дрона, м (зависит от размера и сложности). */
  minTurnRadius: number;
  /** Безопасный отступ от стен/потолка, м. */
  safeMargin: number;
  /** Эффективная ширина площадки по X с учётом отступов, м. */
  effectiveWidth: number;
  /** Эффективная глубина площадки по Z с учётом отступов, м. */
  effectiveDepth: number;
  /** Эффективная высота площадки по Y с учётом отступов (пол y = 0), м. */
  effectiveHeight: number;
}

/** Виртуальные размеры «бесконечной» площадки (ширина × глубина × высота), м. */
const UNLIMITED_ROOM: readonly [number, number, number] = [60, 60, 25];

/** Коэффициенты сложности: beginner — просторно, pro — плотнее к стенам. */
interface DifficultyProfile {
  /** Множитель минимального радиуса разворота. */
  turnRadiusFactor: number;
  /** Базовый безопасный отступ для эталонного 5" дрона, м. */
  baseMarginM: number;
  /** Множитель масштаба отступа относительно размера дрона. */
  marginScaleFactor: number;
}

const DIFFICULTY_PROFILES: Record<Difficulty, DifficultyProfile> = {
  beginner: { turnRadiusFactor: 2.6, baseMarginM: 1.5, marginScaleFactor: 1.6 },
  intermediate: { turnRadiusFactor: 2.0, baseMarginM: 1.0, marginScaleFactor: 1.15 },
  pro: { turnRadiusFactor: 1.5, baseMarginM: 0.6, marginScaleFactor: 0.85 },
};

/** Эталонный размер дрона (5 дюймов ≈ 127 мм), от которого масштабируются отступы. */
const REFERENCE_DRONE_MM = 127;

/**
 * Вычисляет лётные лимиты на основе `droneSizeMm` и `difficulty`.
 *  - Чем больше дрон — тем больше радиус разворота и отступы.
 *  - beginner: большие отступы и радиус; pro: плотнее к стенам.
 *  - При `isUnlimited === true` используется виртуальная площадка 60 × 60 × 25 м.
 */
export function getFlightLimits(config: TrackConfig): FlightLimits {
  const [roomW, roomD, roomH]: readonly [number, number, number] = config.isUnlimited
    ? UNLIMITED_ROOM
    : [config.roomWidth, config.roomDepth, config.roomHeight];

  const profile = DIFFICULTY_PROFILES[config.difficulty];
  // Масштаб относительно эталонного 5" дрона (меньший дрон — меньше требования).
  const droneScale = Math.max(config.droneSizeMm, 1) / REFERENCE_DRONE_MM;

  // Радиус разворота: не меньше полутора размахов дрона, линейно растёт с размером
  // и сложностью (beginner — широкие дуги, pro — резкие).
  const minTurnRadius = Math.max(
    (config.droneSizeMm / 1000) * 1.5,
    1.2 * droneScale * profile.turnRadiusFactor,
  );

  // Безопасный отступ: база сложности, масштабированная под размер дрона.
  const safeMargin =
    (profile.baseMarginM + (profile.marginScaleFactor - 1) * droneScale) *
    Math.max(droneScale, 0.5);

  // Зазор от пола — на вращающиеся пропеллеры (низ дрона не должен задевать пол).
  const floorClearance = Math.max((config.droneSizeMm / 1000) * 0.5, 0.15);

  // Эффективные габариты: из размеров комнаты вычитаем отступы
  // (по X/Z — с обеих сторон, по Y — сверху safeMargin, снизу floorClearance).
  const effectiveWidth = roomW - 2 * safeMargin;
  const effectiveDepth = roomD - 2 * safeMargin;
  const effectiveHeight = roomH - safeMargin - floorClearance;

  return { minTurnRadius, safeMargin, effectiveWidth, effectiveDepth, effectiveHeight };
}

/* ------------------------------------------------------------------ */
/* 3. Поворот ворот по касательной                                       */
/* ------------------------------------------------------------------ */

/** Мировая ось «вверх» (Y-up). */
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Вычисляет углы Эйлера `[rx, ry, rz]` (порядок XYZ, как в Three.js по умолчанию),
 * разворачивающие локальную ось ворот `+Z` строго вдоль вектора `tangent`,
 * без завала горизонта (roll относительно собственной оси Z равен 0).
 *
 * Логика: плоскость ворот перпендикулярна касательной, вертикаль ворот совпадает
 * с проекцией мировой оси Y (горизонт не заваливается). Для вырожденных случаев
 * (tangent почти параллелен Y) используется стабильный запасной ориентир.
 *
 * @param tangent вектор направления полёта через ворота (не обязательно нормирован).
 * @returns `[rx, ry, rz]` в радианах.
 */
export function computeGateRotation(tangent: THREE.Vector3): [number, number, number] {
  const dir = tangent.clone();
  if (dir.lengthSq() < 1e-12) {
    return [0, 0, 0];
  }
  dir.normalize();

  // Локальная «вверх» ворота (локальная ось Y) ортогональна dir и максимально
  // близка к мировой Y: up = normalize(Y - (Y·dir)·dir).
  const up = WORLD_UP.clone().addScaledVector(dir, -WORLD_UP.dot(dir));
  if (up.lengthSq() < 1e-8) {
    // Касательная почти вертикальна (нырок/петля): берём любой перпендикуляр,
    // ориентируясь на мировую X (при её вырожденности — на Z).
    up.set(1, 0, 0).addScaledVector(dir, -dir.x);
    if (up.lengthSq() < 1e-8) {
      up.set(0, 0, 1).addScaledVector(dir, -dir.z);
    }
  }
  up.normalize();

  // Правая система: локальная X = up × dir (тогда dir — локальная +Z).
  const right = new THREE.Vector3().crossVectors(up, dir).normalize();

  // Матрица базиса [right | up | dir] = ориентация ворот; извлекаем Эйлер XYZ.
  const m = new THREE.Matrix4().makeBasis(right, up, dir);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');

  return [e.x, e.y, e.z];
}

/* ------------------------------------------------------------------ */
/* 4. Углы рамки ворот                                                  */
/* ------------------------------------------------------------------ */

/**
 * Возвращает мировые координаты 4 углов прямоугольной рамки ворот (Y-up).
 * Проём симметричен относительно центра `position`: ширина — вдоль локальной X,
 * высота — вдоль локальной Y; локальная +Z смотрит вдоль касательной.
 *
 * @param position центр ворот `[x, y, z]`, м.
 * @param rotation углы Эйлера `[rx, ry, rz]`, рад (обычно из `computeGateRotation`).
 * @param width ширина проёма, м.
 * @param height высота проёма, м.
 * @returns 4 вектора в порядке обхода против часовой (если смотреть вдоль локальной +Z):
 *          нижний левый → нижний правый → верхний правый → верхний левый.
 */
export function getGateCorners(
  position: [number, number, number],
  rotation: [number, number, number],
  width: number,
  height: number,
): THREE.Vector3[] {
  const hw = width / 2;
  const hh = height / 2;

  // Локальные углы проёма (плоскость XY ворот, центр в нуле).
  const localCorners: ReadonlyArray<readonly [number, number]> = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];

  const quaternion = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rotation[0], rotation[1], rotation[2], 'XYZ'),
  );
  const center = new THREE.Vector3(position[0], position[1], position[2]);

  return localCorners.map(([lx, ly]) =>
    new THREE.Vector3(lx, ly, 0).applyQuaternion(quaternion).add(center),
  );
}
