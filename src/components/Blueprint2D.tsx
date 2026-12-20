/**
 * src/components/Blueprint2D.tsx
 * Шаг 6 — 2D-чертёж трассы (план сверху, XZ) + таблица спецификации ворот.
 *
 * SVG имеет id="track-blueprint-svg" — на него опираются
 * exportBlueprintSVG()/exportBlueprintPNG() из `src/utils/exporters.ts`.
 * Единицы — метры, вид сверху: X вправо, Z вниз. Полотно сплайна рисуется
 * лентой фиксированной ширины; ворота — перпендикулярными линиями проёма.
 */

import type { CSSProperties } from 'react';
import type { GateData, TrackBlueprint } from '../types/track';

/** Ширина ленты трека на чертеже (м). */
const TRACK_WIDTH = 0.9;
/** Отступ рамки чертежа (м). */
const MARGIN = 1.2;

interface Blueprint2DProps {
  blueprint: TrackBlueprint;
}

type Pt2 = [number, number];

/** Линейная интерполяция между точками полилинии по длине (арку-параметр). */
function samplePolyline(pts: ReadonlyArray<Pt2>, closed: boolean, t: number): { p: Pt2; tangent: Pt2 } {
  const n = pts.length;
  if (n === 0) return { p: [0, 0], tangent: [1, 0] };
  if (n === 1) return { p: [pts[0]![0], pts[0]![1]], tangent: [1, 0] };

  const segs: Array<{ a: Pt2; b: Pt2; len: number }> = [];
  let total = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len });
    total += len;
  }
  if (closed) {
    const a = pts[n - 1]!;
    const b = pts[0]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, len });
    total += len;
  }
  if (total <= 0) return { p: [pts[0]![0], pts[0]![1]], tangent: [1, 0] };

  let target = Math.min(Math.max(t, 0), 1) * total;
  for (const s of segs) {
    if (target <= s.len || s === segs[segs.length - 1]) {
      const k = s.len > 0 ? target / s.len : 0;
      const p: Pt2 = [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k];
      const dx = s.b[0] - s.a[0];
      const dy = s.b[1] - s.a[1];
      const l = Math.hypot(dx, dy) || 1;
      return { p, tangent: [dx / l, dy / l] };
    }
    target -= s.len;
  }
  return { p: [pts[0]![0], pts[0]![1]], tangent: [1, 0] };
}

/** Смещение точки вдоль нормали к касательной. */
function offsetPoint(p: Pt2, tangent: Pt2, d: number): Pt2 {
  return [p[0] - tangent[1] * d, p[1] + tangent[0] * d];
}

/** Прогресс (0..1) от начала сплайна до ближайшей опорной точки рядом с воротами. */
function gateProgress(gate: GateData, spline: ReadonlyArray<Pt2>): number {
  let bestIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < spline.length; i++) {
    const s = spline[i]!;
    const d = Math.hypot(s[0] - gate.position[0], s[1] - gate.position[2]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return spline.length > 1 ? bestIdx / (spline.length - 1) : 0;
}

export default function Blueprint2D({ blueprint }: Blueprint2DProps) {
  const { config, gates, splinePoints } = blueprint;

  // Мир (метры, план XZ) -> экран SVG (Y вниз = мировая Z).
  const worldPts: Pt2[] = splinePoints.map((p) => [p[0], p[2]]);

  // Границы чертежа: комната или bounding box трассы.
  const halfW = config.isUnlimited
    ? Math.max(4, ...worldPts.map((p) => Math.abs(p[0]))) + MARGIN
    : config.roomWidth / 2 + MARGIN;
  const halfD = config.isUnlimited
    ? Math.max(4, ...worldPts.map((p) => Math.abs(p[1]))) + MARGIN
    : config.roomDepth / 2 + MARGIN;

  const scale = 34; // px на метр
  const vw = Math.round(halfW * 2 * scale);
  const vh = Math.round(halfD * 2 * scale);
  const sx = (x: number) => (x + halfW) * scale;
  const sy = (z: number) => (z + halfD) * scale;

  // Лента трека: два края + смыкающиеся торцы.
  const N = 240;
  const leftEdge: string[] = [];
  const rightEdge: string[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const { p, tangent } = samplePolyline(worldPts, true, t);
    const l = offsetPoint(p, tangent, TRACK_WIDTH / 2);
    const r = offsetPoint(p, tangent, -TRACK_WIDTH / 2);
    leftEdge.push(`${sx(l[0]).toFixed(1)},${sy(l[1]).toFixed(1)}`);
    rightEdge.push(`${sx(r[0]).toFixed(1)},${sy(r[1]).toFixed(1)}`);
  }
  const ribbonPath = `M ${leftEdge.join(' L ')} L ${rightEdge.reverse().join(' L ')} Z`;

  // Линии ворот: перпендикуляр ширине проёма.
  const gateLines = gates.map((g) => {
    const t = gateProgress(g, worldPts);
    const { p, tangent } = samplePolyline(worldPts, true, t);
    const nrm: Pt2 = [-tangent[1], tangent[0]];
    const hw = g.width / 2;
    return {
      gate: g,
      x1: sx(p[0] + nrm[0] * hw),
      y1: sy(p[1] + nrm[1] * hw),
      x2: sx(p[0] - nrm[0] * hw),
      y2: sy(p[1] - nrm[1] * hw),
      cx: sx(p[0]),
      cy: sy(p[1]),
    };
  });

  const gridStep = 1; // 1 м
  const gridV: number[] = [];
  for (let x = Math.ceil(-halfW); x <= Math.floor(halfW); x += gridStep) gridV.push(x);
  const gridH: number[] = [];
  for (let z = Math.ceil(-halfD); z <= Math.floor(halfD); z += gridStep) gridH.push(z);

  const trickColor = (type: GateData['type']): string =>
    type === 'standard' ? '#1d4ed8' : '#b91c1c';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <svg
        id="track-blueprint-svg"
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${vw} ${vh}`}
        width={vw}
        height={vh}
        style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 8, maxWidth: '100%' }}
      >
        {/* Сетка 1×1 м */}
        <g stroke="#e2e8f0" strokeWidth={1}>
          {gridV.map((x) => (
            <line key={`v${x}`} x1={sx(x)} y1={0} x2={sx(x)} y2={vh} />
          ))}
          {gridH.map((z) => (
            <line key={`h${z}`} x1={0} y1={sy(z)} x2={vw} y2={sy(z)} />
          ))}
        </g>

        {/* Габарит комнаты */}
        {!config.isUnlimited && (
          <rect
            x={sx(-config.roomWidth / 2)}
            y={sy(-config.roomDepth / 2)}
            width={config.roomWidth * scale}
            height={config.roomDepth * scale}
            fill="none"
            stroke="#64748b"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}

        {/* Оси */}
        <line x1={sx(0)} y1={0} x2={sx(0)} y2={vh} stroke="#94a3b8" strokeWidth={1} strokeDasharray="2 4" />
        <line x1={0} y1={sy(0)} x2={vw} y2={sy(0)} stroke="#94a3b8" strokeWidth={1} strokeDasharray="2 4" />

        {/* Лента трека */}
        <path d={ribbonPath} fill="#dbeafe" fillOpacity={0.75} stroke="#93c5fd" strokeWidth={1} />
        <polyline
          points={worldPts.map((p) => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ')}
          fill="none"
          stroke="#2563eb"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />

        {/* Ворота */}
        {gateLines.map((gl) => (
          <g key={gl.gate.id}>
            <line
              x1={gl.x1}
              y1={gl.y1}
              x2={gl.x2}
              y2={gl.y2}
              stroke={trickColor(gl.gate.type)}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <circle cx={gl.cx} cy={gl.cy} r={9} fill="#ffffff" stroke={trickColor(gl.gate.type)} strokeWidth={1.5} />
            <text
              x={gl.cx}
              y={gl.cy + 3.5}
              textAnchor="middle"
              fontSize={11}
              fontFamily="monospace"
              fill={trickColor(gl.gate.type)}
            >
              {gl.gate.index + 1}
            </text>
          </g>
        ))}

        {/* Подпись масштаба */}
        <text x={10} y={vh - 10} fontSize={12} fontFamily="monospace" fill="#475569">
          План XZ · клетка 1 м · X→, Z↓ · Y-up (высота ворот в таблице)
        </text>
      </svg>

      {/* Таблица спецификации */}
      <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}>
        <thead>
          <tr style={{ background: '#f1f5f9' }}>
            {['№', 'Тип', 'X (м)', 'Y (м)', 'Z (м)', 'Проём Ш×В (м)', 'До след. (прям.)', 'До след. (сплайн)', 'Зазор до стены'].map(
              (h) => (
                <th key={h} style={{ border: '1px solid #cbd5e1', padding: '4px 8px', textAlign: 'left' }}>
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {gates.map((g) => (
            <tr key={g.id}>
              <td style={cellStyle}>{g.index + 1}</td>
              <td style={{ ...cellStyle, color: trickColor(g.type) }}>{g.type}</td>
              <td style={cellStyle}>{g.position[0].toFixed(2)}</td>
              <td style={cellStyle}>{g.position[1].toFixed(2)}</td>
              <td style={cellStyle}>{g.position[2].toFixed(2)}</td>
              <td style={cellStyle}>
                {g.width.toFixed(2)} × {g.height.toFixed(2)}
              </td>
              <td style={cellStyle}>{g.distanceToNextStraight.toFixed(2)} м</td>
              <td style={cellStyle}>{g.distanceToNextSpline.toFixed(2)} м</td>
              <td style={cellStyle}>{g.wallClearance.toFixed(2)} м</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const cellStyle: CSSProperties = {
  border: '1px solid #cbd5e1',
  padding: '3px 8px',
  fontFamily: 'monospace',
};
