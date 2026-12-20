/**
 * src/components/Blueprint2D.tsx
 * Подшаг 6.1 — векторный инженерный SVG-чертёж трассы (TrackBlueprint).
 *
 * Два вида на одном листе:
 *   1) План X–Z (вид сверху) — сетка 1 м, контур помещения, размерные линии
 *      габаритов комнаты, траектория (splinePoints), ворота с учётом поворота
 *      вокруг оси Y, номера, стрелки направления пролёта, выноски расстояний.
 *   2) Профиль X–Y (вид сбоку) — пол Y=0, потолок Y=roomHeight, проекция
 *      траектории и ворот, выноски высоты центра каждого гейта от пола.
 * В правом нижнем углу — штамп (название проекта, класс дрона, габариты
 * ворот, totalLength, seed).
 *
 * Файлы прошлых шагов не изменяет; только читает TrackBlueprint.
 */

import type { GateData, TrackBlueprint } from '../types/track';
import { TRICK_LABELS } from '../core/generator';

/* ------------------------------------------------------------------ */
/* Константы листа                                                     */
/* ------------------------------------------------------------------ */

const SVG_W = 1100;
const SVG_H = 950;

/** Область плана (вид сверху X–Z) — верхняя часть листа. */
const PLAN = { x: 40, y: 78, w: 1020, h: 430 };
/** Область профиля (вид сбоку X–Y) — нижняя часть листа. */
const PROFILE = { x: 40, y: 560, w: 1020, h: 280 };

const INK = '#1e293b'; // основные тёмные линии
const INK_SOFT = '#475569';
const GRID = '#dbe3ee'; // сетка 1 м
const DIM = '#b91c1c'; // размерные линии
const GATE_STD = '#ea580c'; // стандартные / стартовые акценты
const GATE_TRICK = '#7e22ce'; // трюковые ворота
const SPLINE = '#0369a1'; // траектория

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

/* ------------------------------------------------------------------ */
/* Вспомогательные типы / функции                                      */
/* ------------------------------------------------------------------ */

interface Viewport {
  /** пикселей на метр */
  scale: number;
  /** мировая X центра чертежа */
  cx: number;
  /** мировая Z центра чертежа (для плана) */
  cz: number;
  /** мировая Y центра чертежа (для профиля) */
  cy: number;
}

const fmt = (v: number, digits = 1): string =>
  v.toFixed(digits).replace('.', ',');

/** Границы трассы по осям (по воротам + опорным точкам сплайна). */
function trackBounds(bp: TrackBlueprint): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const pts: [number, number, number][] = [...bp.splinePoints];
  for (const g of bp.gates) {
    pts.push(g.position);
    // запас на половину ширины ворот (грубая оценка габарита в плане)
    pts.push([g.position[0] + g.width / 2, g.position[1], g.position[2]]);
    pts.push([g.position[0] - g.width / 2, g.position[1], g.position[2]]);
  }
  if (pts.length === 0) {
    return { minX: -5, maxX: 5, minZ: -5, maxZ: 5, minY: 0, maxY: 1 };
  }
  for (const [x, y, z] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minZ, maxZ, minY, maxY };
}

/**
 * Автоматический масштаб px/м: чтобы вся комната (или габариты трассы при
 * isUnlimited) с отступами вписалась в область чертежа.
 */
function makePlanViewport(bp: TrackBlueprint): Viewport {
  const b = trackBounds(bp);
  const cfg = bp.config;
  const worldW = cfg.isUnlimited ? b.maxX - b.minX : cfg.roomWidth;
  const worldD = cfg.isUnlimited ? b.maxZ - b.minZ : cfg.roomDepth;
  const pad = 1.6; // метры запаса по краям
  const sx = PLAN.w / (Math.max(worldW, 2) + pad * 2);
  const sz = PLAN.h / (Math.max(worldD, 2) + pad * 2);
  const scale = Math.min(sx, sz);
  const cx = cfg.isUnlimited ? (b.minX + b.maxX) / 2 : 0;
  const cz = cfg.isUnlimited ? (b.minZ + b.maxZ) / 2 : 0;
  return { scale, cx, cz, cy: 0 };
}

/** Профиль использует тот же масштаб по X, что и план (единый чертёж). */
function makeProfileViewport(bp: TrackBlueprint, planScale: number): Viewport {
  const b = trackBounds(bp);
  const cfg = bp.config;
  const worldH = cfg.isUnlimited
    ? Math.max(b.maxY, 1)
    : Math.max(cfg.roomHeight, 1);
  const topPad = 1.0;
  const bottomPad = 0.6;
  const scaleY = PROFILE.h / (worldH + topPad + bottomPad);
  const scale = Math.min(planScale, scaleY);
  const cy = worldH / 2;
  const cx = cfg.isUnlimited ? (b.minX + b.maxX) / 2 : 0;
  return { scale, cx, cz: 0, cy };
}

/* ------------------------------------------------------------------ */
/* Примитивы чертежа                                                   */
/* ------------------------------------------------------------------ */

function DimArrows({
  x1,
  y1,
  x2,
  y2,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const a = 6;
  const spread = Math.PI / 7;
  const arrow = (px: number, py: number, dir: number) => {
    const p1x = px - a * Math.cos(dir - spread);
    const p1y = py - a * Math.sin(dir - spread);
    const p2x = px - a * Math.cos(dir + spread);
    const p2y = py - a * Math.sin(dir + spread);
    return `M ${px} ${py} L ${p1x} ${p1y} M ${px} ${py} L ${p2x} ${p2y}`;
  };
  return (
    <path
      d={`${arrow(x1, y1, ang)} ${arrow(x2, y2, ang + Math.PI)}`}
      stroke={DIM}
      strokeWidth={1}
      fill="none"
    />
  );
}

/** Стрелка направления пролёта ворот (в плоскости чертежа). */
function FlowArrow({
  x,
  y,
  angleRad,
  length = 16,
  color,
}: {
  x: number;
  y: number;
  angleRad: number;
  length?: number;
  color: string;
}) {
  const tx = x + length * Math.cos(angleRad);
  const ty = y + length * Math.sin(angleRad);
  const a = 5;
  const spread = Math.PI / 6;
  const h1x = tx - a * Math.cos(angleRad - spread);
  const h1y = ty - a * Math.sin(angleRad - spread);
  const h2x = tx - a * Math.cos(angleRad + spread);
  const h2y = ty - a * Math.sin(angleRad + spread);
  return (
    <g stroke={color} strokeWidth={1.4} fill="none">
      <line x1={x} y1={y} x2={tx} y2={ty} />
      <path d={`M ${tx} ${ty} L ${h1x} ${h1y} M ${tx} ${ty} L ${h2x} ${h2y}`} />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* План X–Z                                                            */
/* ------------------------------------------------------------------ */

function PlanView({ bp, vp }: { bp: TrackBlueprint; vp: Viewport }) {
  const cfg = bp.config;
  const px = (wx: number) => PLAN.x + PLAN.w / 2 + (wx - vp.cx) * vp.scale;
  const pz = (wz: number) => PLAN.y + PLAN.h / 2 + (wz - vp.cz) * vp.scale;

  // Габарит рисуемой области (комната или трасса) в метрах
  const b = trackBounds(bp);
  const halfW = cfg.isUnlimited ? (b.maxX - b.minX) / 2 + 1 : cfg.roomWidth / 2;
  const halfD = cfg.isUnlimited ? (b.maxZ - b.minZ) / 2 + 1 : cfg.roomDepth / 2;
  const gridMinX = cfg.isUnlimited ? Math.floor(b.minX - 1) : -halfW;
  const gridMaxX = cfg.isUnlimited ? Math.ceil(b.maxX + 1) : halfW;
  const gridMinZ = cfg.isUnlimited ? Math.floor(b.minZ - 1) : -halfD;
  const gridMaxZ = cfg.isUnlimited ? Math.ceil(b.maxZ + 1) : halfD;

  // Сетка 1 м
  const gridLines: React.ReactNode[] = [];
  for (let gx = gridMinX; gx <= gridMaxX; gx += 1) {
    gridLines.push(
      <line
        key={`gv${gx}`}
        x1={px(gx)}
        y1={PLAN.y}
        x2={px(gx)}
        y2={PLAN.y + PLAN.h}
        stroke={GRID}
        strokeWidth={gx === 0 ? 1.2 : 0.6}
      />,
    );
  }
  for (let gz = gridMinZ; gz <= gridMaxZ; gz += 1) {
    gridLines.push(
      <line
        key={`gh${gz}`}
        x1={PLAN.x}
        y1={pz(gz)}
        x2={PLAN.x + PLAN.w}
        y2={pz(gz)}
        stroke={GRID}
        strokeWidth={gz === 0 ? 1.2 : 0.6}
      />,
    );
  }

  const roomX1 = px(-cfg.roomWidth / 2);
  const roomX2 = px(cfg.roomWidth / 2);
  const roomZ1 = pz(-cfg.roomDepth / 2);
  const roomZ2 = pz(cfg.roomDepth / 2);

  const dimY = PLAN.y + PLAN.h + 26; // размерная линия ширины (снизу)
  const dimX = PLAN.x - 24; // размерная линия глубины (слева)

  const splinePath = bp.splinePoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${px(p[0])} ${pz(p[2])}`)
    .join(' ');

  return (
    <g fontFamily={FONT}>
      {/* Рамка вида */}
      <rect
        x={PLAN.x}
        y={PLAN.y}
        width={PLAN.w}
        height={PLAN.h}
        fill="#ffffff"
        stroke={INK_SOFT}
        strokeWidth={1}
      />
      {gridLines}

      {/* Контур помещения */}
      {!cfg.isUnlimited && (
        <rect
          x={roomX1}
          y={roomZ1}
          width={roomX2 - roomX1}
          height={roomZ2 - roomZ1}
          fill="none"
          stroke={INK}
          strokeWidth={2}
        />
      )}

      {/* Внешние размерные линии габаритов комнаты */}
      {!cfg.isUnlimited && (
        <g fontSize={12} fill={DIM}>
          <line x1={roomX1} y1={dimY} x2={roomX2} y2={dimY} stroke={DIM} strokeWidth={1} />
          <line x1={roomX1} y1={roomZ2} x2={roomX1} y2={dimY + 5} stroke={DIM} strokeWidth={0.6} strokeDasharray="3 2" />
          <line x1={roomX2} y1={roomZ2} x2={roomX2} y2={dimY + 5} stroke={DIM} strokeWidth={0.6} strokeDasharray="3 2" />
          <DimArrows x1={roomX1} y1={dimY} x2={roomX2} y2={dimY} />
          <text x={(roomX1 + roomX2) / 2} y={dimY + 15} textAnchor="middle">
            {fmt(cfg.roomWidth)} м (roomWidth)
          </text>

          <line x1={dimX} y1={roomZ1} x2={dimX} y2={roomZ2} stroke={DIM} strokeWidth={1} />
          <line x1={roomX1} y1={roomZ1} x2={dimX - 5} y2={roomZ1} stroke={DIM} strokeWidth={0.6} strokeDasharray="3 2" />
          <line x1={roomX1} y1={roomZ2} x2={dimX - 5} y2={roomZ2} stroke={DIM} strokeWidth={0.6} strokeDasharray="3 2" />
          <DimArrows x1={dimX} y1={roomZ1} x2={dimX} y2={roomZ2} />
          <text
            x={dimX - 8}
            y={(roomZ1 + roomZ2) / 2}
            textAnchor="middle"
            transform={`rotate(-90 ${dimX - 8} ${(roomZ1 + roomZ2) / 2})`}
          >
            {fmt(cfg.roomDepth)} м (roomDepth)
          </text>
        </g>
      )}

      {/* Траектория (сплайн) */}
      {bp.splinePoints.length > 1 && (
        <path d={splinePath} fill="none" stroke={SPLINE} strokeWidth={1.8} strokeDasharray="7 4" />
      )}
      {bp.splinePoints.length > 0 && (
        <circle cx={px(bp.splinePoints[0]![0])} cy={pz(bp.splinePoints[0]![2])} r={4} fill="#16a34a" stroke="#fff" strokeWidth={1} />
      )}

      {/* Ворота */}
      {bp.gates.map((gate) => (
        <PlanGate key={gate.id} gate={gate} px={px} pz={pz} scale={vp.scale} />
      ))}

      <text x={PLAN.x} y={PLAN.y - 10} fontSize={15} fontWeight={700} fill={INK}>
        ВИД СВЕРХУ — ПЛАН X–Z (сетка 1 м){cfg.isUnlimited ? ' · сцена без границ' : ''}
      </text>
    </g>
  );
}

function PlanGate({
  gate,
  px,
  pz,
  scale,
}: {
  gate: GateData;
  px: (x: number) => number;
  pz: (z: number) => number;
  scale: number;
}) {
  const [gx, gy, gz] = gate.position;
  const ry = gate.rotation[1]; // поворот вокруг вертикальной оси Y
  const hw = gate.width / 2;
  // Локальная ось X ворот в мировой плоскости X–Z после поворота на ry:
  const dx = Math.cos(ry);
  const dz = -Math.sin(ry);
  // Локальная нормаль (ось +Z ворот) — сторона входа / направление пролёта:
  const nx = Math.sin(ry);
  const nz = Math.cos(ry);

  const x1 = px(gx - hw * dx);
  const z1 = pz(gz - hw * dz);
  const x2 = px(gx + hw * dx);
  const z2 = pz(gz + hw * dz);
  const isTrick = gate.type !== 'standard';
  const color = isTrick ? GATE_TRICK : GATE_STD;
  const cx = px(gx);
  const cz = pz(gz);

  // Выноска расстояния до следующих ворот — перпендикулярно к середине
  // «следующего» пролёта (упрощённо: смещение вверх-влево от ворот).
  const label = `${fmt(gate.distanceToNextStraight)} м`;

  // Угол направления пролёта в экранных координатах SVG (X→вправо, Z→вниз)
  const flowAngle = Math.atan2(nz * scale, nx * scale);

  return (
    <g fontFamily={FONT}>
      {/* Стойки (крайние точки проёма) */}
      <line x1={x1} y1={z1} x2={x2} y2={z2} stroke={color} strokeWidth={3} strokeLinecap="round" />
      <circle cx={x1} cy={z1} r={3} fill={color} />
      <circle cx={x2} cy={z2} r={3} fill={color} />
      {/* Стрелка направления пролёта */}
      <FlowArrow x={cx} y={cz} angleRad={flowAngle} color={color} />
      {/* Номер ворот */}
      <g transform={`translate(${cx + 10}, ${cz - 10})`}>
        <rect x={-2} y={-11} width={30} height={15} rx={3} fill="#fff" stroke={color} strokeWidth={1} />
        <text x={13} y={0} fontSize={11} fontWeight={700} fill={color} textAnchor="middle">
          #{gate.index + 1}
        </text>
      </g>
      {/* Выноска расстояния до следующих ворот */}
      <g stroke={INK_SOFT} strokeWidth={0.7} fill={INK_SOFT}>
        <line x1={cx} y1={cz} x2={cx - 16} y2={cz + 18} />
        <text x={cx - 19} y={cz + 30} fontSize={10} textAnchor="middle" stroke="none">
          {label}
        </text>
      </g>
      {/* Пометка высоты центра (мелко, чтобы не дублировать профиль) */}
      <text x={cx} y={cz + 42} fontSize={9} fill={INK_SOFT} textAnchor="middle">
        Y={fmt(gy, 2)}
      </text>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Профиль X–Y                                                         */
/* ------------------------------------------------------------------ */

function ProfileView({ bp, vp }: { bp: TrackBlueprint; vp: Viewport }) {
  const cfg = bp.config;
  const px = (wx: number) => PROFILE.x + PROFILE.w / 2 + (wx - vp.cx) * vp.scale;
  const py = (wy: number) => PROFILE.y + PROFILE.h / 2 - (wy - vp.cy) * vp.scale;

  const floorY = py(0);
  const ceilY = py(cfg.roomHeight);
  const inFrame = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo + 2), hi - 2);

  const splinePath = bp.splinePoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${px(p[0])} ${inFrame(py(p[1]), PROFILE.y, PROFILE.y + PROFILE.h)}`)
    .join(' ');

  return (
    <g fontFamily={FONT}>
      <rect
        x={PROFILE.x}
        y={PROFILE.y}
        width={PROFILE.w}
        height={PROFILE.h}
        fill="#ffffff"
        stroke={INK_SOFT}
        strokeWidth={1}
      />

      {/* Вертикальная сетка 1 м (общий масштаб с планом) */}
      {Array.from(
        { length: Math.floor(PROFILE.w / vp.scale) + 1 },
        (_, i) => i,
      ).map((i) => {
        const wx = Math.floor(vp.cx - PROFILE.w / 2 / vp.scale) + i;
        const x = px(wx);
        if (x < PROFILE.x || x > PROFILE.x + PROFILE.w) return null;
        return (
          <line
            key={`pv${wx}`}
            x1={x}
            y1={PROFILE.y}
            x2={x}
            y2={PROFILE.y + PROFILE.h}
            stroke={GRID}
            strokeWidth={wx === 0 ? 1.2 : 0.6}
          />
        );
      })}

      {/* Пол Y = 0 */}
      <line x1={PROFILE.x} y1={floorY} x2={PROFILE.x + PROFILE.w} y2={floorY} stroke={INK} strokeWidth={2} />
      <text x={PROFILE.x + 6} y={floorY - 4} fontSize={10} fill={INK_SOFT}>
        ПОЛ Y = 0
      </text>

      {/* Потолок Y = roomHeight */}
      {!cfg.isUnlimited && (
        <>
          <line
            x1={PROFILE.x}
            y1={ceilY}
            x2={PROFILE.x + PROFILE.w}
            y2={ceilY}
            stroke={INK}
            strokeWidth={1.4}
            strokeDasharray="10 4"
          />
          <text x={PROFILE.x + 6} y={ceilY + 12} fontSize={10} fill={INK_SOFT}>
            ПОТОЛОК Y = {fmt(cfg.roomHeight)} м
          </text>
        </>
      )}

      {/* Проекция траектории */}
      {bp.splinePoints.length > 1 && (
        <path d={splinePath} fill="none" stroke={SPLINE} strokeWidth={1.8} strokeDasharray="7 4" />
      )}

      {/* Ворота в профиле: стойки + высота центра */}
      {bp.gates.map((gate) => {
        const [gx, gy] = gate.position;
        const cyp = inFrame(py(gy), PROFILE.y, PROFILE.y + PROFILE.h);
        const halfH = (gate.height / 2) * vp.scale;
        const color = gate.type !== 'standard' ? GATE_TRICK : GATE_STD;
        const baseY = inFrame(floorY, PROFILE.y, PROFILE.y + PROFILE.h);
        return (
          <g key={gate.id}>
            {/* Прём ворот (вертикальный отрезок) */}
            <line
              x1={px(gx)}
              y1={cyp - halfH}
              x2={px(gx)}
              y2={cyp + halfH}
              stroke={color}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <circle cx={px(gx)} cy={cyp} r={3} fill={color} />
            {/* Выноска высоты от пола */}
            <line x1={px(gx)} y1={cyp} x2={px(gx)} y2={baseY} stroke={INK_SOFT} strokeWidth={0.6} strokeDasharray="3 2" />
            <text x={px(gx) + 4} y={cyp - halfH - 5} fontSize={10} fill={INK_SOFT}>
              #{gate.index + 1} Y = {fmt(gy, 2)} м
            </text>
          </g>
        );
      })}

      <text x={PROFILE.x} y={PROFILE.y - 10} fontSize={15} fontWeight={700} fill={INK}>
        ВИД СБОКУ — ПРОФИЛЬ ВЫСОТ X–Y
      </text>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Штамп                                                               */
/* ------------------------------------------------------------------ */

function TitleBlock({ bp }: { bp: TrackBlueprint }) {
  const cfg = bp.config;
  const W = 330;
  const H = 118;
  const x = SVG_W - 40 - W;
  const y = SVG_H - 40 - H;
  const rows: Array<[string, string]> = [
    ['Проект', 'FPV Race Track Generator'],
    ['Класс дрона', `${cfg.dronePreset} · ${cfg.droneSizeMm} мм`],
    ['Габариты ворот', `${fmt(cfg.gateWidth)} × ${fmt(cfg.gateHeight)} м`],
    ['Длина трассы', `${bp.totalLength.toFixed(1)} м`],
    ['Seed', `${cfg.seed}`],
  ];
  return (
    <g fontFamily={FONT}>
      <rect x={x} y={y} width={W} height={H} fill="#f8fafc" stroke={INK} strokeWidth={1.5} />
      <line x1={x} y1={y + 22} x2={x + W} y2={y + 22} stroke={INK} strokeWidth={1} />
      <text x={x + 10} y={y + 15} fontSize={12} fontWeight={700} fill={INK}>
        ЧЕРТЁЖ ТРАССЫ · М 1:{Math.round(1 / 0.05)} → авто-масштаб
      </text>
      {rows.map(([k, v], i) => (
        <g key={k}>
          <line x1={x} y1={y + 22 + i * 19} x2={x + W} y2={y + 22 + i * 19} stroke={GRID} strokeWidth={1} />
          <text x={x + 10} y={y + 22 + (i + 1) * 19 - 6} fontSize={10.5} fill={INK_SOFT}>
            {k}
          </text>
          <text x={x + 118} y={y + 22 + (i + 1) * 19 - 6} fontSize={10.5} fontWeight={600} fill={INK}>
            {v}
          </text>
        </g>
      ))}
      {!bp.isValid && (
        <text x={x + 10} y={y + H + 14} fontSize={10} fontWeight={700} fill={DIM}>
          ВНИМАНИЕ: трасса невалидна (см. warnings)
        </text>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Таблица спецификации ворот (Подшаг 6.2)                               */
/* ------------------------------------------------------------------ */

/** Человекочитаемое название типа ворот. */
function gateTypeLabel(type: GateData['type']): string {
  return type === 'standard' ? 'Стандартные' : TRICK_LABELS[type];
}

/** Угол поворота ворот вокруг оси Y (yaw) в градусах. */
function yawDegrees(gate: GateData): number {
  return (gate.rotation[1] * 180) / Math.PI;
}

const SPEC_HEADERS = [
  '№',
  'Тип элемента',
  'Координаты центра (X, Y, Z), м',
  'Yaw, °',
  'Габариты W × H, м',
  'Дистанция до след. ворот (по прямой / по траектории), м',
  'Мин. зазор до стен, м',
];

const SPEC_COL_WIDTHS = ['4%', '20%', '19%', '7%', '11%', '25%', '14%'];

function SpecificationTable({ bp }: { bp: TrackBlueprint }) {
  const gates = [...bp.gates].sort((a, b) => a.index - b.index);
  const isLast = (g: GateData) => g.index === gates.length - 1;
  const clearance = (g: GateData) =>
    bp.config.isUnlimited ? '∞' : `${fmt(g.wallClearance, 2)} м`;

  return (
    <div
      style={{
        width: SVG_W + 48,
        margin: '16px auto 0',
        background: '#ffffff',
        border: `2px solid ${INK}`,
        boxShadow: '0 4px 18px rgba(15, 23, 42, 0.18)',
        padding: 24,
        boxSizing: 'border-box',
        fontFamily: FONT,
        color: INK,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          borderBottom: `1.5px solid ${INK}`,
          paddingBottom: 6,
          marginBottom: 10,
        }}
      >
        <span style={{ fontSize: 16, fontWeight: 800 }}>
          СПЕЦИФИКАЦИЯ ВОРОТ — лист 2
        </span>
        <span style={{ fontSize: 11, color: INK_SOFT }}>
          Единицы: метры · углы: градусы · всего ворот: {gates.length}
        </span>
      </div>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: 11.5,
        }}
      >
        <colgroup>
          {SPEC_COL_WIDTHS.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr style={{ background: '#f1f5f9' }}>
            {SPEC_HEADERS.map((h) => (
              <th
                key={h}
                style={{
                  border: `1px solid ${INK_SOFT}`,
                  padding: '6px 8px',
                  textAlign: 'left',
                  fontWeight: 700,
                  fontSize: 11,
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {gates.map((g, i) => {
            const isTrick = g.type !== 'standard';
            const accent = isTrick ? GATE_TRICK : GATE_STD;
            const [x, y, z] = g.position;
            return (
              <tr
                key={g.id}
                style={{ background: i % 2 === 1 ? '#f8fafc' : '#ffffff' }}
              >
                <td
                  style={{
                    border: `1px solid ${INK_SOFT}`,
                    padding: '5px 8px',
                    fontWeight: 700,
                    color: accent,
                    whiteSpace: 'nowrap',
                  }}
                >
                  #{g.index + 1}
                </td>
                <td style={{ border: `1px solid ${INK_SOFT}`, padding: '5px 8px' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      background: accent,
                      marginRight: 6,
                    }}
                  />
                  {gateTypeLabel(g.type)}
                </td>
                <td
                  style={{
                    border: `1px solid ${INK_SOFT}`,
                    padding: '5px 8px',
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  ({fmt(x, 2)}; {fmt(y, 2)}; {fmt(z, 2)})
                </td>
                <td
                  style={{
                    border: `1px solid ${INK_SOFT}`,
                    padding: '5px 8px',
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {fmt(yawDegrees(g), 1)}°
                </td>
                <td
                  style={{
                    border: `1px solid ${INK_SOFT}`,
                    padding: '5px 8px',
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {fmt(g.width, 2)} × {fmt(g.height, 2)}
                </td>
                <td
                  style={{
                    border: `1px solid ${INK_SOFT}`,
                    padding: '5px 8px',
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {isLast(g)
                    ? '— (финал круга)'
                    : `${fmt(g.distanceToNextStraight, 2)} / ${fmt(g.distanceToNextSpline, 2)}`}
                </td>
                <td
                  style={{
                    border: `1px solid ${INK_SOFT}`,
                    padding: '5px 8px',
                    whiteSpace: 'nowrap',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {clearance(g)}
                </td>
              </tr>
            );
          })}
          {gates.length === 0 && (
            <tr>
              <td
                colSpan={SPEC_HEADERS.length}
                style={{
                  border: `1px solid ${INK_SOFT}`,
                  padding: 10,
                  textAlign: 'center',
                  color: INK_SOFT,
                }}
              >
                Ворота на трассе отсутствуют
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div style={{ marginTop: 8, fontSize: 10.5, color: INK_SOFT }}>
        Примечания: координаты — центр проёма (Y-up, пол Y = 0); Yaw — поворот
        плоскости ворот вокруг вертикальной оси Y; дистанции указаны до следующих
        по порядку ворот (последние ворота замыкают круг); зазор «∞» — сцена без
        границ помещения (isUnlimited).
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Компонент                                                           */
/* ------------------------------------------------------------------ */

export default function Blueprint2D({ blueprint }: { blueprint: TrackBlueprint }) {
  const planVp = makePlanViewport(blueprint);
  const profileVp = makeProfileViewport(blueprint, planVp.scale);

  return (
    <div
      style={{
        background: '#eef2f7',
        overflow: 'auto',
        width: '100%',
        height: '100%',
        padding: 16,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: SVG_W + 48,
          margin: '0 auto',
          background: '#ffffff',
          border: `2px solid ${INK}`,
          boxShadow: '0 4px 18px rgba(15, 23, 42, 0.18)',
          padding: 24,
          boxSizing: 'border-box',
        }}
      >
        <svg
          id="track-blueprint-svg"
          width={SVG_W}
          height={SVG_H}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          xmlns="http://www.w3.org/2000/svg"
          style={{ display: 'block', background: '#ffffff' }}
        >
          {/* Заголовок листа */}
          <text x={SVG_W / 2} y={38} textAnchor="middle" fontSize={22} fontWeight={800} fill={INK} fontFamily={FONT}>
            FPV-ТРАССА — ВЕКТОРНЫЙ ЧЕРТЁЖ (план / профиль)
          </text>
          <line x1={20} y1={52} x2={SVG_W - 20} y2={52} stroke={INK} strokeWidth={1.5} />

          <PlanView bp={blueprint} vp={planVp} />
          <ProfileView bp={blueprint} vp={profileVp} />
          <TitleBlock bp={blueprint} />
        </svg>
      </div>
      <SpecificationTable bp={blueprint} />
    </div>
  );
}
