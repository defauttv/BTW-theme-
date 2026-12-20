/**
 * src/core/collision.ts
 * Шаг 2.2 — валидация трассы: зазоры ворот до стен/пола/потолка и пересечения ворот.
 *
 * Чистые функции без побочных эффектов. Использует `getGateCorners` и
 * `getFlightLimits` из `src/core/math.ts`. Система координат: Y-up, метры;
 * центр пола комнаты — [0, 0, 0], X ∈ [-W/2, +W/2], Z ∈ [-D/2, +D/2], Y ∈ [0, H].
 */

import type { GateData, TrackConfig } from '../types/track';
import { getFlightLimits, getGateCorners } from './math';

/** Результат валидации ворот трассы. */
export interface GateValidationResult {
  /** true — нарушений нет (`violations === 0`). */
  isValid: boolean;
  /** Счётчик нарушений (выход углов за границы / пересечения ворот). */
  violations: number;
  /** Человекочитаемые предупреждения на русском (без дубликатов). */
  warnings: string[];
  /** Минимальный зазор от габарита каждых ворот до границ комнаты, м (по индексу массива `gates`). */
  wallClearances: number[];
}

/** Минимально допустимая высота углов ворот над полом, м. */
const MIN_CORNER_Y = 0.05;

/** Значение зазора для «бесконечной» сцены (`isUnlimited: true`), м. */
const UNLIMITED_CLEARANCE = 999;

/**
 * Валидирует расположение ворот трассы:
 *  1. Для каждых ворот проверяет все 4 угла рамки на выход за границы комнаты
 *     (X ∈ [-W/2, +W/2], Z ∈ [-D/2, +D/2], Y ∈ [0.05, H]) и считает минимальный
 *     зазор от углов до ближайшей стены/пола/потолка (для `isUnlimited` — 999).
 *  2. Проверяет попарные расстояния между центрами ворот: если расстояние меньше
 *     `Math.max(g1.width, g2.width) * 0.9`, ворота считаются пересекающимися.
 *
 * @param gates ворота трассы (порядок соответствует порядку на трассе).
 * @param config конфигурация генерации (габариты комнаты, `isUnlimited` и т.д.).
 * @returns `{ isValid, violations, warnings, wallClearances }`.
 */
export function validateGates(
  gates: GateData[],
  config: TrackConfig,
): GateValidationResult {
  let violations = 0;
  const warnings: string[] = [];
  const wallClearances: number[] = [];

  /** Добавляет предупреждение только если такого ещё нет (без дубликатов). */
  const addWarning = (text: string): void => {
    if (!warnings.includes(text)) {
      warnings.push(text);
    }
  };

  // Габариты комнаты: при isUnlimited берём виртуальную площадку из getFlightLimits.
  const limits = getFlightLimits(config);
  const halfWidth = config.isUnlimited ? limits.effectiveWidth / 2 : config.roomWidth / 2;
  const halfDepth = config.isUnlimited ? limits.effectiveDepth / 2 : config.roomDepth / 2;
  const roomHeight = config.isUnlimited ? limits.effectiveHeight : config.roomHeight;

  // --- 1. Проверка углов каждых ворот на выход за границы комнаты --------------
  for (const gate of gates) {
    const corners = getGateCorners(gate.position, gate.rotation, gate.width, gate.height);

    let clearance: number;
    if (config.isUnlimited) {
      clearance = UNLIMITED_CLEARANCE;
    } else {
      // Минимальный зазор от всех 4 углов до ближайшей стены / пола / потолка.
      clearance = Number.POSITIVE_INFINITY;
      for (const c of corners) {
        const distToWallX = halfWidth - Math.abs(c.x); // до стен x = ±W/2
        const distToWallZ = halfDepth - Math.abs(c.z); // до стен z = ±D/2
        const distToFloor = c.y;                       // до пола y = 0
        const distToCeiling = roomHeight - c.y;        // до потолка y = H
        clearance = Math.min(
          clearance,
          distToWallX,
          distToWallZ,
          distToFloor,
          distToCeiling,
        );
      }
    }
    wallClearances.push(clearance);

    // Фактические нарушения границ (проверяем даже при isUnlimited — пол обязателен).
    for (let ci = 0; ci < corners.length; ci++) {
      const c = corners[ci];
      if (c === undefined) continue;

      const outX = !config.isUnlimited && (c.x < -halfWidth || c.x > halfWidth);
      const outZ = !config.isUnlimited && (c.z < -halfDepth || c.z > halfDepth);
      const outYTop = !config.isUnlimited && c.y > roomHeight;
      const belowFloor = c.y <= MIN_CORNER_Y;

      if (outX) {
        violations++;
        addWarning(
          `Ворота ${gate.id}: угол ${ci + 1} выходит за боковую стену по X ` +
            `(x=${c.x.toFixed(2)} м, граница ±${halfWidth.toFixed(2)} м).`,
        );
      }
      if (outZ) {
        violations++;
        addWarning(
          `Ворота ${gate.id}: угол ${ci + 1} выходит за стену по глубине Z ` +
            `(z=${c.z.toFixed(2)} м, граница ±${halfDepth.toFixed(2)} м).`,
        );
      }
      if (outYTop) {
        violations++;
        addWarning(
          `Ворота ${gate.id}: угол ${ci + 1} выше потолка ` +
            `(y=${c.y.toFixed(2)} м, потолок ${roomHeight.toFixed(2)} м).`,
        );
      }
      if (belowFloor) {
        violations++;
        addWarning(
          `Ворота ${gate.id}: угол ${ci + 1} ниже допустимой высоты над полом ` +
            `(y=${c.y.toFixed(2)} м ≤ ${MIN_CORNER_Y} м).`,
        );
      }
    }
  }

  // --- 2. Попарная проверка пересечений ворот -----------------------------------
  for (let i = 0; i < gates.length; i++) {
    const g1 = gates[i];
    if (g1 === undefined) continue;
    for (let j = i + 1; j < gates.length; j++) {
      const g2 = gates[j];
      if (g2 === undefined) continue;

      const dx = g1.position[0] - g2.position[0];
      const dy = g1.position[1] - g2.position[1];
      const dz = g1.position[2] - g2.position[2];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const minDistance = Math.max(g1.width, g2.width) * 0.9;

      if (distance < minDistance) {
        violations++;
        addWarning(
          `Ворота ${g1.id} и ${g2.id}: расстояние между центрами ${distance.toFixed(2)} м ` +
            `меньше минимального ${minDistance.toFixed(2)} м — пересечение ворот.`,
        );
      }
    }
  }

  return { isValid: violations === 0, violations, warnings, wallClearances };
}
