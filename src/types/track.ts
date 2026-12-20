/**
 * src/types/track.ts
 * Строгие TypeScript-типы — единый контракт данных для всего приложения.
 *
 * Система координат: Y-up, все единицы — МЕТРЫ.
 *   X — ширина комнаты (roomWidth)
 *   Y — высота от пола (0 = пол, roomHeight = потолок)
 *   Z — глубина комнаты (roomDepth)
 */

/** Пресеты классов FPV-дронов (по диагонали рамы / диаметру винтов). */
export type DronePreset = '65mm' | '75mm' | '2.5inch' | '3.5inch' | '5inch';

/** Типы трюковых ворот на трассе. */
export type TrickType = 'powerloop' | 'split-s' | 'dive' | 'slalom' | 'corkscrew';

/** Уровень сложности трассы. */
export type Difficulty = 'beginner' | 'intermediate' | 'pro';

/** Полная конфигурация генерации трассы (входные параметры). */
export interface TrackConfig {
  /** Выбранный пресет дрона. */
  dronePreset: DronePreset;
  /** Размер дрона в миллиметрах (габарит, влияет на минимальные зазоры). */
  droneSizeMm: number;
  /** Ширина стандартных ворот, метры. */
  gateWidth: number;
  /** Высота стандартных ворот, метры. */
  gateHeight: number;
  /** Ширина комнаты по оси X, метры. */
  roomWidth: number;
  /** Глубина комнаты по оси Z, метры. */
  roomDepth: number;
  /** Высота комнаты по оси Y, метры. */
  roomHeight: number;
  /** true — размеры комнаты не ограничены (бесконечная сцена). */
  isUnlimited: boolean;
  /** Количество ворот на трассе. */
  gateCount: number;
  /** Сложность трассы. */
  difficulty: Difficulty;
  /** Разрешённые трюковые типы ворот. */
  tricks: TrickType[];
  /** Seed детерминированной генерации (PRNG). */
  seed: number;
}

/** Одни ворота на трассе (выходные данные генератора). */
export interface GateData {
  /** Уникальный идентификатор (например, `gate-3`). */
  id: string;
  /** Порядковый номер ворот на трассе (0-based). */
  index: number;
  /** Тип: обычные ('standard') или трюковые. */
  type: 'standard' | TrickType;
  /** Позиция центра ворот [x, y, z] в метрах (Y-up: X — ширина, Y — высота от пола, Z — глубина). */
  position: [number, number, number];
  /** Поворот ворот [rx, ry, rz] в радианах. */
  rotation: [number, number, number];
  /** Проём по ширине, метры. */
  width: number;
  /** Проём по высоте, метры. */
  height: number;
  /** Расстояние до следующих ворот по прямой, метры. */
  distanceToNextStraight: number;
  /** Расстояние до следующих ворот вдоль сплайна трека, метры. */
  distanceToNextSpline: number;
  /** Минимальный зазор от границ комнаты до габарита ворот, метры. */
  wallClearance: number;
}

/** Итоговый чертёж трассы — результат генерации и вход для 3D-рендера. */
export interface TrackBlueprint {
  /** Конфигурация, из которой построена трасса. */
  config: TrackConfig;
  /** Ворота трассы в порядке следования. */
  gates: GateData[];
  /** Опорные точки сплайна трека [x, y, z], метры. */
  splinePoints: [number, number, number][];
  /** Общая длина трека (по сплайну), метры. */
  totalLength: number;
  /** false — трасса невалидна (нарушены зазоры / недостаточно места). */
  isValid: boolean;
  /** Предупреждения генератора (некритичные проблемы). */
  warnings: string[];
}
