import type { TrackBlueprint } from './types/track';
import Viewport3D from './components/Viewport3D';

/** Тестовый чертёж трассы (до подключения генератора из src/core/). */
const TEST_BLUEPRINT: TrackBlueprint = {
  config: {
    dronePreset: '5inch',
    droneSizeMm: 250,
    gateWidth: 1.2,
    gateHeight: 1.2,
    roomWidth: 20,
    roomDepth: 30,
    roomHeight: 6,
    isUnlimited: false,
    gateCount: 4,
    difficulty: 'intermediate',
    tricks: ['powerloop', 'split-s'],
    seed: 42,
  },
  gates: [],
  splinePoints: [
    [-6, 1.0, 12],
    [-4, 1.6, 7],
    [0, 2.2, 3],
    [5, 1.8, -1],
    [6, 1.2, -6],
    [2, 2.6, -10],
    [-4, 1.4, -12],
  ],
  totalLength: 42.5,
  isValid: true,
  warnings: [],
};

function App() {
  return (
    <div style={{ width: '100vw', height: '100vh', margin: 0, padding: 0, overflow: 'hidden' }}>
      <Viewport3D blueprint={TEST_BLUEPRINT} showDimensions={false} />
    </div>
  );
}

export default App;
