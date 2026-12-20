/**
 * src/App.tsx — корневой компонент (Шаг 5).
 * Компактная шапка сверху; ниже flex-контейнер: Sidebar (настройки) + Viewport3D (сцена).
 * blueprint пересчитывается автоматически при любом изменении config (useMemo).
 */

import { useMemo, useState } from 'react';
import type { TrackConfig } from './types/track';
import { DEFAULT_CONFIG, generateTrack } from './core/generator';
import Sidebar from './components/Sidebar';
import Viewport3D from './components/Viewport3D';
import './App.css';

function App() {
  const [config, setConfig] = useState<TrackConfig>(DEFAULT_CONFIG);
  const [showDimensions, setShowDimensions] = useState<boolean>(false);

  const blueprint = useMemo(() => generateTrack(config), [config]);

  return (
    <div className="app-root">
      {/* Шапка: слева бренд, справа место под будущие вкладки «3D / Чертеж» и экспорт (Шаги 6–7) */}
      <header className="app-header">
        <div className="app-header-left">
          <span className="app-logo">▲</span>
          <h1 className="app-title">FPV Track Generator</h1>
          <span className="app-subtitle">3D-генератор трасс для FPV-гонок</span>
        </div>
        <div className="app-header-right">{/* Шаг 6–7: вкладки «3D / Чертеж», кнопки экспорта */}</div>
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
          <Viewport3D blueprint={blueprint} showDimensions={showDimensions} />
        </main>
      </div>
    </div>
  );
}

export default App;
