/**
 * src/components/Sidebar.tsx
 * Панель настроек трассы (Шаг 5): полный редактор TrackConfig + диагностика blueprint.
 * Тёмная инженерная тема: фон #1e293b, текст #f8fafc, ширина ~340px, вертикальная прокрутка.
 */

import type { CSSProperties } from 'react';
import type { Difficulty, DronePreset, TrickType, TrackBlueprint, TrackConfig } from '../types/track';
import { DEFAULT_GATE_SIZE_M, DRONE_PRESET_MM, TRICK_LABELS } from '../core/generator';

interface SidebarProps {
  config: TrackConfig;
  onChange: (newConfig: TrackConfig) => void;
  showDimensions: boolean;
  onToggleDimensions: (val: boolean) => void;
  blueprint: TrackBlueprint;
}

const DRONE_PRESETS: { id: DronePreset; label: string }[] = [
  { id: '65mm', label: '65mm' },
  { id: '75mm', label: '75mm' },
  { id: '2.5inch', label: '2.5"' },
  { id: '3.5inch', label: '3.5"' },
  { id: '5inch', label: '5"' },
];

const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: 'beginner', label: 'Новичок' },
  { id: 'intermediate', label: 'Средний' },
  { id: 'pro', label: 'Про' },
];

const ALL_TRICKS: TrickType[] = ['powerloop', 'split-s', 'dive', 'slalom', 'corkscrew'];

// ---------- стили ----------

const sSection: CSSProperties = {
  borderBottom: '1px solid #334155',
  paddingBottom: 14,
  marginBottom: 14,
};

const sTitle: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#7dd3fc',
  margin: '0 0 8px',
};

const sLabel: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  fontSize: 12,
  color: '#cbd5e1',
  margin: '6px 0 2px',
};

const sInput: CSSProperties = {
  width: 84,
  boxSizing: 'border-box',
  background: '#0f172a',
  border: '1px solid #334155',
  borderRadius: 6,
  color: '#f8fafc',
  padding: '4px 8px',
  fontSize: 13,
};

const sRange: CSSProperties = {
  flex: 1,
  accentColor: '#38bdf8',
  cursor: 'pointer',
};

const sChip = (active: boolean): CSSProperties => ({
  flex: '1 1 auto',
  padding: '6px 4px',
  fontSize: 12,
  fontWeight: active ? 700 : 500,
  color: active ? '#0f172a' : '#cbd5e1',
  background: active ? '#38bdf8' : '#0f172a',
  border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
  borderRadius: 6,
  cursor: 'pointer',
});

const sCheckRow: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  fontSize: 12.5,
  color: '#e2e8f0',
  margin: '5px 0',
  cursor: 'pointer',
};

export default function Sidebar({ config, onChange, showDimensions, onToggleDimensions, blueprint }: SidebarProps) {
  const patch = (partial: Partial<TrackConfig>) => onChange({ ...config, ...partial });

  const clampNum = (value: number, min: number, max: number, fallback: number): number =>
    Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

  const applyPreset = (preset: DronePreset) => {
    const gate = DEFAULT_GATE_SIZE_M[preset];
    patch({
      dronePreset: preset,
      droneSizeMm: DRONE_PRESET_MM[preset],
      gateWidth: gate.width,
      gateHeight: gate.height,
    });
  };

  const toggleTrick = (trick: TrickType, checked: boolean) => {
    const tricks = checked
      ? [...config.tricks.filter((t) => t !== trick), trick]
      : config.tricks.filter((t) => t !== trick);
    patch({ tricks });
  };

  const regenerate = () => patch({ seed: Math.floor(Math.random() * 1_000_000_000) });

  return (
    <aside
      style={{
        width: 340,
        minWidth: 340,
        height: '100%',
        overflowY: 'auto',
        background: '#1e293b',
        color: '#f8fafc',
        padding: '14px 16px 24px',
        boxSizing: 'border-box',
        borderRight: '1px solid #334155',
        fontFamily: 'system-ui, "Segoe UI", sans-serif',
      }}
    >
      {/* Класс и размер дрона */}
      <section style={sSection}>
        <h3 style={sTitle}>Класс и размер дрона</h3>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {DRONE_PRESETS.map((p) => (
            <button key={p.id} type="button" style={sChip(config.dronePreset === p.id)} onClick={() => applyPreset(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <label style={sLabel}>
          <span>Размер дрона, мм</span>
          <input
            type="number"
            min={20}
            max={1000}
            step={5}
            style={sInput}
            value={config.droneSizeMm}
            onChange={(e) => patch({ droneSizeMm: clampNum(Number(e.target.value), 20, 1000, config.droneSizeMm) })}
          />
        </label>
      </section>

      {/* Габариты ворот */}
      <section style={sSection}>
        <h3 style={sTitle}>Габариты ворот</h3>
        <label style={sLabel}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
            Ширина, м
            <input
              type="range"
              min={0.3}
              max={4}
              step={0.1}
              style={sRange}
              value={config.gateWidth}
              onChange={(e) => patch({ gateWidth: Number(e.target.value) })}
            />
          </span>
          <input
            type="number"
            min={0.3}
            max={4}
            step={0.1}
            style={sInput}
            value={config.gateWidth}
            onChange={(e) => patch({ gateWidth: clampNum(Number(e.target.value), 0.3, 4, config.gateWidth) })}
          />
        </label>
        <label style={sLabel}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
            Высота, м
            <input
              type="range"
              min={0.3}
              max={4}
              step={0.1}
              style={sRange}
              value={config.gateHeight}
              onChange={(e) => patch({ gateHeight: Number(e.target.value) })}
            />
          </span>
          <input
            type="number"
            min={0.3}
            max={4}
            step={0.1}
            style={sInput}
            value={config.gateHeight}
            onChange={(e) => patch({ gateHeight: clampNum(Number(e.target.value), 0.3, 4, config.gateHeight) })}
          />
        </label>
      </section>

      {/* Размеры помещения */}
      <section style={sSection}>
        <h3 style={sTitle}>Размеры помещения</h3>
        <label style={sCheckRow}>
          <input
            type="checkbox"
            checked={config.isUnlimited}
            onChange={(e) => patch({ isUnlimited: e.target.checked })}
            style={{ accentColor: '#38bdf8' }}
          />
          <span>Неограниченное пространство (isUnlimited)</span>
        </label>
        {!config.isUnlimited && (
          <>
            {(
              [
                { key: 'roomWidth', label: 'Ширина (X), м', value: config.roomWidth },
                { key: 'roomDepth', label: 'Глубина (Z), м', value: config.roomDepth },
                { key: 'roomHeight', label: 'Высота (Y), м', value: config.roomHeight },
              ] as const
            ).map((f) => (
              <label key={f.key} style={sLabel}>
                <span>{f.label}</span>
                <input
                  type="number"
                  min={2.5}
                  step={0.5}
                  style={sInput}
                  value={f.value}
                  onChange={(e) =>
                    patch({ [f.key]: clampNum(Number(e.target.value), 2.5, 500, f.value) } as Partial<TrackConfig>)
                  }
                />
              </label>
            ))}
          </>
        )}
      </section>

      {/* Сложность и трасса */}
      <section style={sSection}>
        <h3 style={sTitle}>Сложность и трасса</h3>
        <label style={sLabel}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
            Количество ворот
            <input
              type="range"
              min={3}
              max={30}
              step={1}
              style={sRange}
              value={config.gateCount}
              onChange={(e) => patch({ gateCount: Number(e.target.value) })}
            />
          </span>
          <input
            type="number"
            min={3}
            max={30}
            step={1}
            style={sInput}
            value={config.gateCount}
            onChange={(e) => patch({ gateCount: clampNum(Number(e.target.value), 3, 30, config.gateCount) })}
          />
        </label>
        <div style={{ fontSize: 12, color: '#cbd5e1', margin: '8px 0 4px' }}>Сложность</div>
        <div style={{ display: 'flex', gap: 6 }}>
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              style={sChip(config.difficulty === d.id)}
              onClick={() => patch({ difficulty: d.id })}
            >
              {d.label}
            </button>
          ))}
        </div>
      </section>

      {/* Тренируемые трюки */}
      <section style={sSection}>
        <h3 style={sTitle}>Тренируемые трюки</h3>
        {ALL_TRICKS.map((t) => (
          <label key={t} style={sCheckRow}>
            <input
              type="checkbox"
              checked={config.tricks.includes(t)}
              onChange={(e) => toggleTrick(t, e.target.checked)}
              style={{ accentColor: '#38bdf8', marginTop: 2 }}
            />
            <span>{TRICK_LABELS[t]}</span>
          </label>
        ))}
      </section>

      {/* Управление и диагностика */}
      <section>
        <h3 style={sTitle}>Управление и диагностика</h3>
        <label style={sCheckRow}>
          <input
            type="checkbox"
            checked={showDimensions}
            onChange={(e) => onToggleDimensions(e.target.checked)}
            style={{ accentColor: '#38bdf8' }}
          />
          <span>Показать 3D-размеры на сцене</span>
        </label>

        <button
          type="button"
          onClick={regenerate}
          style={{
            width: '100%',
            marginTop: 10,
            padding: '10px 12px',
            fontSize: 13.5,
            fontWeight: 700,
            color: '#0f172a',
            background: 'linear-gradient(135deg, #38bdf8, #22d3ee)',
            border: 'none',
            borderRadius: 8,
            cursor: 'pointer',
            boxShadow: '0 2px 10px rgba(56, 189, 248, 0.35)',
          }}
        >
          ⟳ Сгенерировать новую трассу
        </button>
        <label style={sLabel}>
          <span>Seed</span>
          <input
            type="number"
            min={0}
            step={1}
            style={sInput}
            value={config.seed}
            onChange={(e) => patch({ seed: clampNum(Math.floor(Number(e.target.value)), 0, 1_000_000_000, config.seed) })}
          />
        </label>

        {/* Инфо-блок */}
        <div
          style={{
            marginTop: 10,
            padding: 10,
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: 8,
            fontSize: 12.5,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: '#94a3b8' }}>Длина круга:</span>
            <strong>{blueprint.totalLength.toFixed(1)} м</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ color: '#94a3b8' }}>Ворота:</span>
            <strong>{blueprint.gates.length} шт.</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#94a3b8' }}>Статус:</span>
            <strong style={{ color: blueprint.isValid ? '#4ade80' : '#f87171' }}>
              {blueprint.isValid ? '✓ Валидна' : '✗ Невалидна'}
            </strong>
          </div>
          {blueprint.warnings.length > 0 && (
            <ul
              style={{
                margin: '8px 0 0',
                padding: '8px 10px',
                listStyle: 'none',
                background: 'rgba(249, 115, 22, 0.12)',
                border: '1px solid rgba(249, 115, 22, 0.5)',
                borderRadius: 6,
                color: '#fdba74',
              }}
            >
              {blueprint.warnings.map((w, i) => (
                <li key={i} style={{ marginBottom: 4, lineHeight: 1.35 }}>
                  ⚠ {w}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </aside>
  );
}
