/**
 * src/components/Sidebar.tsx
 * Шаг 5 — панель параметров генерации (TrackConfig) с живым применением.
 */

import type { CSSProperties } from 'react';
import type { Difficulty, DronePreset, TrackConfig, TrickType } from '../types/track';
import { DRONE_PRESET_MM } from '../core/generator';

interface SidebarProps {
  config: TrackConfig;
  onChange: (next: TrackConfig) => void;
}

const DRONE_PRESETS: DronePreset[] = ['65mm', '75mm', '2.5inch', '3.5inch', '5inch'];
const DIFFICULTIES: Array<{ value: Difficulty; label: string }> = [
  { value: 'beginner', label: 'Новичок' },
  { value: 'intermediate', label: 'Средний' },
  { value: 'pro', label: 'Про' },
];
const TRICKS: Array<{ value: TrickType; label: string }> = [
  { value: 'powerloop', label: 'Powerloop' },
  { value: 'split-s', label: 'Split-S' },
  { value: 'dive', label: 'Дайв' },
  { value: 'slalom', label: 'Слалом' },
  { value: 'corkscrew', label: 'Пробка' },
];

const labelStyle: CSSProperties = { display: 'block', fontSize: 12, color: '#94a3b8', marginBottom: 4 };
const rowStyle: CSSProperties = { marginBottom: 12 };
const inputStyle: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '6px 8px',
  borderRadius: 6,
  border: '1px solid #334155',
  background: '#0f172a',
  color: '#e2e8f0',
};

export default function Sidebar({ config, onChange }: SidebarProps) {
  const set = <K extends keyof TrackConfig>(key: K, value: TrackConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const setPreset = (preset: DronePreset) => {
    onChange({ ...config, dronePreset: preset, droneSizeMm: DRONE_PRESET_MM[preset] });
  };

  const toggleTrick = (trick: TrickType) => {
    const has = config.tricks.includes(trick);
    set('tricks', has ? config.tricks.filter((t) => t !== trick) : [...config.tricks, trick]);
  };

  return (
    <aside
      style={{
        width: 260,
        flexShrink: 0,
        padding: 16,
        background: '#111827',
        borderRight: '1px solid #1f2937',
        color: '#e2e8f0',
        overflowY: 'auto',
      }}
    >
      <h2 style={{ fontSize: 15, marginTop: 0, marginBottom: 14 }}>Параметры трассы</h2>

      <div style={rowStyle}>
        <label style={labelStyle}>Класс дрона</label>
        <select style={inputStyle} value={config.dronePreset} onChange={(e) => setPreset(e.target.value as DronePreset)}>
          {DRONE_PRESETS.map((p) => (
            <option key={p} value={p}>
              {p} ({DRONE_PRESET_MM[p]} мм)
            </option>
          ))}
        </select>
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Сложность</label>
        <select style={inputStyle} value={config.difficulty} onChange={(e) => set('difficulty', e.target.value as Difficulty)}>
          {DIFFICULTIES.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Количество ворот: {config.gateCount}</label>
        <input
          type="range"
          min={4}
          max={16}
          step={1}
          value={config.gateCount}
          onChange={(e) => set('gateCount', Number(e.target.value))}
          style={{ width: '100%' }}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Ширина ворот (м): {config.gateWidth.toFixed(2)}</label>
        <input
          type="range"
          min={0.4}
          max={2}
          step={0.05}
          value={config.gateWidth}
          onChange={(e) => set('gateWidth', Number(e.target.value))}
          style={{ width: '100%' }}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Высота ворот (м): {config.gateHeight.toFixed(2)}</label>
        <input
          type="range"
          min={0.4}
          max={2}
          step={0.05}
          value={config.gateHeight}
          onChange={(e) => set('gateHeight', Number(e.target.value))}
          style={{ width: '100%' }}
        />
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Комната Ш × Г × В (м)</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="number"
            min={4}
            style={inputStyle}
            value={config.roomWidth}
            onChange={(e) => set('roomWidth', Math.max(4, Number(e.target.value) || 4))}
            title="roomWidth (X)"
          />
          <input
            type="number"
            min={4}
            style={inputStyle}
            value={config.roomDepth}
            onChange={(e) => set('roomDepth', Math.max(4, Number(e.target.value) || 4))}
            title="roomDepth (Z)"
          />
          <input
            type="number"
            min={2.5}
            style={inputStyle}
            value={config.roomHeight}
            onChange={(e) => set('roomHeight', Math.max(2.5, Number(e.target.value) || 2.5))}
            title="roomHeight (Y)"
          />
        </div>
      </div>

      <div style={rowStyle}>
        <label style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 6, color: '#e2e8f0' }}>
          <input
            type="checkbox"
            checked={config.isUnlimited}
            onChange={(e) => set('isUnlimited', e.target.checked)}
          />
          Бесконечная сцена
        </label>
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Трюковые ворота</label>
        {TRICKS.map((t) => (
          <label key={t.value} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, marginBottom: 4 }}>
            <input type="checkbox" checked={config.tricks.includes(t.value)} onChange={() => toggleTrick(t.value)} />
            {t.label}
          </label>
        ))}
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>Seed: {config.seed}</label>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="number"
            style={inputStyle}
            value={config.seed}
            onChange={(e) => set('seed', Math.floor(Number(e.target.value) || 0))}
          />
          <button
            type="button"
            onClick={() => set('seed', Math.floor(Math.random() * 1_000_000))}
            style={{ ...inputStyle, width: 'auto', cursor: 'pointer' }}
          >
            🎲
          </button>
        </div>
      </div>
    </aside>
  );
}
