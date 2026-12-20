/**
 * src/App.tsx
 * Подшаг 7.2 — финальная сборка: тестовая страница генератора + панель
 * кнопок экспорта/импорта в правой части верхней шапки.
 *
 * Экспорт: SVG / PNG (2D-чертёж), OBJ (3D), JSON (чертёж) — функции из
 * `src/utils/exporters.ts`. Импорт: скрытый <input type="file" accept=".json">,
 * загруженный TrackBlueprint подставляется в состояние и обновляет config.
 */

import { useMemo, useRef, useState } from 'react';
import type { TrackBlueprint, TrackConfig } from './types/track';
import { DRONE_PRESET_MM, generateTrack } from './core/generator';
import {
  exportBlueprintPNG,
  exportBlueprintSVG,
  exportTrackJSON,
  exportTrackOBJ,
  importTrackJSON,
} from './utils/exporters';

/** Базовая конфигурация: 5" дрон, комната 12 × 8 × 4 м, 6 ворот, intermediate. */
const BASE_CONFIG: TrackConfig = {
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

/** Компактная стилизация кнопки панели экспорта. */
const exportButtonStyle: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: '0.8rem',
  border: '1px solid #999',
  borderRadius: 6,
  background: '#f4f4f6',
  color: '#222',
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

function App() {
  /** Конфигурация текущей трассы (обновляется при импорте .json). */
  const [config, setConfig] = useState<TrackConfig>(BASE_CONFIG);
  /** Импортированный чертёж; null — трасса генерируется из config. */
  const [imported, setImported] = useState<TrackBlueprint | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const blueprint = useMemo<TrackBlueprint>(
    () => imported ?? generateTrack(config),
    [imported, config],
  );

  /** Обработка выбора .json файла: импорт чертежа + обновление config. */
  const handleImportFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const input = event.target;
    const file = input.files?.[0];
    if (file === undefined || file === null) return;

    importTrackJSON(file)
      .then((bp) => {
        setImported(bp);
        setConfig(bp.config);
      })
      .catch((err: unknown) => {
        alert(`Не удалось импортировать JSON: ${err instanceof Error ? err.message : String(err)}`);
      })
      .finally(() => {
        input.value = ''; // позволяем повторно загрузить тот же файл
      });
  };

  return (
    <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', maxWidth: 960 }}>
      {/* ---------- Верхняя шапка: заголовок слева, панель экспорта справа ---------- */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          borderBottom: '1px solid #ddd',
          paddingBottom: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <h1 style={{ margin: 0, fontSize: '1.3rem' }}>FPV Track Generator</h1>

        {/* Компактная панель кнопок экспорта/импорта (Подшаг 7.2) */}
        <nav aria-label="Экспорт и импорт трассы" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            style={exportButtonStyle}
            onClick={() => exportBlueprintSVG()}
            title="Скачать 2D-чертёж в формате SVG"
          >
            Скачать SVG
          </button>
          <button
            type="button"
            style={exportButtonStyle}
            onClick={() => exportBlueprintPNG()}
            title="Скачать 2D-чертёж в формате PNG (×2, белый фон)"
          >
            Скачать PNG
          </button>
          <button
            type="button"
            style={exportButtonStyle}
            onClick={() => exportTrackOBJ(blueprint)}
            title="Скачать 3D-модель трассы в формате OBJ"
          >
            Экспорт 3D (.OBJ)
          </button>
          <button
            type="button"
            style={exportButtonStyle}
            onClick={() => exportTrackJSON(blueprint)}
            title="Сохранить TrackBlueprint в JSON"
          >
            Сохранить .JSON
          </button>
          <button
            type="button"
            style={exportButtonStyle}
            onClick={() => fileInputRef.current?.click()}
            title="Загрузить TrackBlueprint из .JSON файла"
          >
            Загрузить .JSON
          </button>
          {/* Скрытый file input для импорта .json */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
        </nav>
      </header>

      <p>
        Конфигурация: 5&quot; дрон ({config.droneSizeMm} мм), комната {config.roomWidth} ×{' '}
        {config.roomDepth} × {config.roomHeight} м, ворот: {config.gateCount}, сложность:{' '}
        {config.difficulty}, seed: {config.seed}.{' '}
        {imported !== null && (
          <b style={{ color: '#0a66c2' }}>Загружен чертёж из .JSON.</b>
        )}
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
