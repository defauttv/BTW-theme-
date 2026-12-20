/**
 * src/App.tsx — корневой компонент (Шаг 5, подшаг 6.2).
 * Компактная шапка сверху (переключатель вкладок «3D-сцена / 2D-чертеж»);
 * ниже flex-контейнер: Sidebar (настройки) + активная рабочая область
 * (Viewport3D или Blueprint2D). blueprint пересчитывается автоматически
 * при любом изменении config (useMemo).
 */

import { useMemo, useState } from 'react';
import type { TrackConfig } from './types/track';
import { DEFAULT_CONFIG, generateTrack } from './core/generator';
import Sidebar from './components/Sidebar';
import Viewport3D from './components/Viewport3D';
import Blueprint2D from './components/Blueprint2D';
import './App.css';

type ActiveTab = '3d' | 'blueprint';

const TABS: Array<{ id: ActiveTab; label: string }> = [
  { id: '3d', label: '3D-сцена' },
  { id: 'blueprint', label: '2D-чертеж' },
];

function App() {
  const [config, setConfig] = useState<TrackConfig>(DEFAULT_CONFIG);
  const [showDimensions, setShowDimensions] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('3d');

  const blueprint = useMemo(() => generateTrack(config), [config]);

  return (
    <div className="app-root">
      {/* Шапка: слева бренд, по центру вкладки (Шаг 6), справа резерв под экспорт (Шаг 7) */}
      <header className="app-header">
        <div className="app-header-left">
          <span className="app-logo">▲</span>
          <h1 className="app-title">FPV Track Generator</h1>
          <span className="app-subtitle">3D-генератор трасс для FPV-гонок</span>
        </div>
        <nav className="app-tabs" aria-label="Переключение видов">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={
                activeTab === tab.id ? 'app-tab app-tab-active' : 'app-tab'
              }
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <div className="app-header-right">{/* Шаг 7: кнопки экспорта */}</div>
      </header>

      <div className="app-body">
        <Sidebar
          config={config}
          onChange={setConfig}
          showDimensions={showDimensions}
          onToggleDimensions={setShowDimensions}
          blueprint={blueprint}
        />
        <main className="app-viewport">
          {activeTab === '3d' ? (
            <Viewport3D blueprint={blueprint} showDimensions={showDimensions} />
          ) : (
            <Blueprint2D blueprint={blueprint} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
