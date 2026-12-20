/**
 * src/App.tsx
 * Шаг 2.3 — временная тестовая страница: вызов generateTrack для 5" дрона
 * и вывод isValid, totalLength, warnings и списка координат ворот.
 * (Полноценный UI/3D-сцена появятся на Шаге 3.)
 */

import { useMemo } from 'react';
import type { TrackConfig } from './types/track';
import { DRONE_PRESET_MM, generateTrack } from './core/generator';

/** Тестовая конфигурация: 5" дрон, комната 12 × 8 × 4 м, 6 ворот, intermediate. */
const TEST_CONFIG: TrackConfig = {
  dronePreset: '5inch',
  droneSizeMm: DRONE_PRESET_MM['5inch'],
  gateWidth: 0.8,
  gateHeight: 0.8,
  roomWidth: 12,
  roomDepth: 8,
  roomHeight: 4,
  isUnlimited: false,
  gateCount: 6,
  difficulty: 'intermediate',
  // Шаг 3.2: трюки встроены в сплайн через buildTrickSegment (подшаг 3.1).
  tricks: ['slalom', 'powerloop'],
  seed: 42,
};

const fmt = (v: number): string => v.toFixed(2);

function App() {
  const blueprint = useMemo(() => generateTrack(TEST_CONFIG), []);

  return (
    <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', maxWidth: 860 }}>
      <h1>FPV Track Generator — тест генератора (Шаг 2.3)</h1>
      <p>
        Конфигурация: 5&quot; дрон ({TEST_CONFIG.droneSizeMm} мм),{' '}
        комната {TEST_CONFIG.roomWidth} × {TEST_CONFIG.roomDepth} × {TEST_CONFIG.roomHeight} м,{' '}
        ворот: {TEST_CONFIG.gateCount}, сложность: {TEST_CONFIG.difficulty}, seed: {TEST_CONFIG.seed}.
      </p>

      <h2>Результат</h2>
      <ul>
        <li>
          <b>isValid:</b>{' '}
          <span style={{ color: blueprint.isValid ? 'green' : 'crimson' }}>
            {String(blueprint.isValid)}
          </span>
        </li>
        <li>
          <b>totalLength:</b> {fmt(blueprint.totalLength)} м
        </li>
      </ul>

      <h3>Warnings ({blueprint.warnings.length})</h3>
      {blueprint.warnings.length === 0 ? (
        <p>— нет —</p>
      ) : (
        <ul>
          {blueprint.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}

      <h3>Ворота ({blueprint.gates.length})</h3>
      <table border={1} cellPadding={6} style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th>#</th>
            <th>ID</th>
            <th>Тип</th>
            <th>Позиция [x, y, z], м</th>
            <th>До след. по прямой, м</th>
            <th>До след. по сплайну, м</th>
            <th>Зазор до стен, м</th>
          </tr>
        </thead>
        <tbody>
          {blueprint.gates.map((g) => (
            <tr key={g.id}>
              <td>{g.index}</td>
              <td>{g.id}</td>
              <td>{g.type}</td>
              <td>
                [{fmt(g.position[0])}, {fmt(g.position[1])}, {fmt(g.position[2])}]
              </td>
              <td>{fmt(g.distanceToNextStraight)}</td>
              <td>{fmt(g.distanceToNextSpline)}</td>
              <td>{fmt(g.wallClearance)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Опорные точки сплайна ({blueprint.splinePoints.length})</h3>
      <ol>
        {blueprint.splinePoints.map((p, i) => (
          <li key={i}>
            [{fmt(p[0])}, {fmt(p[1])}, {fmt(p[2])}]
          </li>
        ))}
      </ol>
    </div>
  );
}

export default App;
