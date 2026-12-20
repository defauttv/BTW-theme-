/**
 * src/App.tsx
 * Финальная сборка приложения (все 7 шагов): Sidebar (параметры) +
 * Viewport3D (Three.js) + Blueprint2D (чертёж + спецификация) + панель
 * кнопок экспорта/импорта в правой части верхней шапки (Подшаг 7.2).
 *
 * Экспорт: SVG / PNG (2D-чертёж), OBJ (3D), JSON (чертёж) — функции из
 * `src/utils/exporters.ts`. Импорт: скрытый <input type="file" accept=".json">,
 * загруженный TrackBlueprint подставляется в состояние и обновляет config.
 */

import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, CSSProperties } from 'react';
import type { TrackBlueprint, TrackConfig } from './types/track';
import { DRONE_PRESET_MM, generateTrack } from './core/generator';
import Sidebar from './components/Sidebar';
import Viewport3D from './components/Viewport3D';
import Blueprint2D from './components/Blueprint2D';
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
const exportButtonStyle: CSSProperties = {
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
  const handleImportFile = (event: ChangeEvent<HTMLInputElement>): void => {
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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', fontFamily: 'system-ui, sans-serif', background: '#0b1220', color: '#e2e8f0' }}>
      {/* ---------- Верхняя шапка: заголовок слева, панель экспорта справа ---------- */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          borderBottom: '1px solid #1f2937',
          padding: '0.6rem 1rem',
          flexShrink: 0,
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

      {/* ---------- Основной макет: Sidebar | Viewport3D | Blueprint2D ---------- */}
      <main style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Sidebar config={config} onChange={(next) => { setImported(null); setConfig(next); }} />

        <section style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', borderBottom: '1px solid #1f2937', flexShrink: 0 }}>
            Комната {config.roomWidth} × {config.roomDepth} × {config.roomHeight} м · ворот: {config.gateCount} ·
            сложность: {config.difficulty} · seed: {config.seed} · длина: {fmt(blueprint.totalLength)} м ·{' '}
            <span style={{ color: blueprint.isValid ? '#4ade80' : '#f87171' }}>
              isValid: {String(blueprint.isValid)}
            </span>
            {imported !== null && <b style={{ color: '#60a5fa' }}> · Загружен чертёж из .JSON.</b>}
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <Viewport3D blueprint={blueprint} />
          </div>
          {blueprint.warnings.length > 0 && (
            <ul style={{ margin: 0, padding: '0.4rem 1rem', listStyle: 'none', fontSize: '0.8rem', color: '#fbbf24', maxHeight: 90, overflowY: 'auto', flexShrink: 0 }}>
              {blueprint.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
        </section>

        <section style={{ width: 560, flexShrink: 0, overflowY: 'auto', padding: '0.75rem 1rem', borderLeft: '1px solid #1f2937', background: '#ffffff', color: '#0f172a' }}>
          <h2 style={{ fontSize: '1rem', marginTop: 0 }}>Чертёж и спецификация</h2>
          <Blueprint2D blueprint={blueprint} />
        </section>
      </main>
    </div>
  );
}

export default App;
