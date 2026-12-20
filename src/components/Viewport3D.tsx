/**
 * src/components/Viewport3D.tsx
 * Подшаги 4.1 + 4.2 — 3D-вьюпорт Three.js по TrackBlueprint.
 *
 * Рендерит: тёмно-графитовый фон, сетку пола (шаг 1 м), полупрозрачный
 * каркас границ помещения (если !isUnlimited), плавную линию траектории
 * по splinePoints, объёмные ворота (П-образная рамка ~0.08 м) с 3D-стрелкой
 * входа (ArrowHelper, локальная ось +Z) и спрайтами номеров/типов трюков.
 * При showDimensions === true — пунктирные размерные линии между центрами
 * соседних ворот (LineDashedMaterial) со спрайтами расстояний в метрах.
 * OrbitControls + ResizeObserver + полный dispose при размонтировании /
 * смене blueprint.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GateData, TrackBlueprint } from '../types/track';

interface Viewport3DProps {
  blueprint: TrackBlueprint;
  showDimensions?: boolean;
}

const BG_COLOR = '#0f172a';
const SPLINE_COLOR = '#38bdf8';
const ROOM_EDGE_COLOR = '#94a3b8';

// --- Цвета ворот (Подшаг 4.2) -------------------------------------------------
const GATE_COLOR_STANDARD = '#f97316'; // оранжевые — обычные ворота
const GATE_COLOR_TRICK = '#a855f7';    // фиолетовые — трюковые
const GATE_COLOR_START = '#22c55e';    // зелёные — первые стартовые (index === 0)
const GATE_TUBE_RADIUS = 0.04;         // толщина трубы ~0.08 м (радиус)
const DIMENSION_COLOR = '#e2e8f0';     // цвет размерных линий

/** Человекочитаемая подпись трюкового типа ворот для спрайта. */
function trickLabel(type: GateData['type']): string | null {
  if (type === 'standard') return null;
  const labels: Record<string, string> = {
    powerloop: 'POWERLOOP',
    'split-s': 'SPLIT-S',
    dive: 'DIVE',
    slalom: 'SLALOM',
    corkscrew: 'CORKSCREW',
  };
  return labels[type] ?? type.toUpperCase();
}

/**
 * Создаёт THREE.Sprite с канвас-текстурой (номер ворот / тип трюка / расстояние).
 * Возвращает спрайт; его материал и текстура попадают в трекинг dispose через
 * addMesh-подобный учёт вызывающего кода.
 */
function makeTextSprite(
  lines: string[],
  colorHex: string,
  textures: THREE.Texture[],
  materials: THREE.Material[],
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontPx = 64;
  const padding = 28;
  const lineHeight = Math.round(fontPx * 1.25);
  if (ctx) {
    ctx.font = `bold ${fontPx}px "Segoe UI", Arial, sans-serif`;
    let maxW = 0;
    for (const line of lines) maxW = Math.max(maxW, ctx.measureText(line).width);
    canvas.width = Math.ceil(maxW + padding * 2);
    canvas.height = Math.ceil(lines.length * lineHeight + padding * 2);
    // Пересоздание размера канваса сбрасывает контекст — перенастраиваем.
    ctx.font = `bold ${fontPx}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Полупрозрачная тёмная подложка для читаемости на любом фоне.
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRect(ctx, 0, 0, canvas.width, canvas.height, 24);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = colorHex;
    roundRect(ctx, 2, 2, canvas.width - 4, canvas.height - 4, 22);
    ctx.stroke();
    ctx.fillStyle = colorHex;
    lines.forEach((line, i) => {
      ctx.fillText(line, canvas.width / 2, padding + lineHeight * (i + 0.5));
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  const scale = 0.005; // метров на пиксель канваса
  sprite.scale.set(canvas.width * scale, canvas.height * scale, 1);
  sprite.renderOrder = 10;
  textures.push(texture);
  materials.push(material);
  return sprite;
}

/** Обход путей со скруглёнными углами (для подложки спрайтов). */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Цвет ворот по типу и индексу (стартовые — зелёные, трюковые — фиолетовые). */
function gateColor(gate: GateData): string {
  if (gate.index === 0) return GATE_COLOR_START;
  if (gate.type !== 'standard') return GATE_COLOR_TRICK;
  return GATE_COLOR_STANDARD;
}

export default function Viewport3D({ blueprint, showDimensions = false }: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Живой ref на showDimensions: размерные линии появятся в Подшаге 4.2,
  // пересоздавать сцену из-за его переключения не нужно.
  const showDimensionsRef = useRef(showDimensions);
  showDimensionsRef.current = showDimensions;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const withDimensions = showDimensionsRef.current; // Подшаг 4.2: размерные линии

    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;

    // --- Сцена / камера / рендерер -----------------------------------------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_COLOR);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000);
    camera.position.set(
      Math.max(blueprint.config.roomWidth * 0.9, 8),
      Math.max(blueprint.config.roomHeight * 1.6, 5),
      Math.max(blueprint.config.roomDepth * 1.2, 10),
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, blueprint.config.roomHeight / 2, 0);
    controls.update();

    // --- Учёт создаваемых ресурсов для последующего dispose ------------------
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const addMesh = (obj: THREE.Object3D) => {
      if (obj instanceof THREE.Sprite) {
        materials.push(obj.material);
      } else if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.LineSegments ||
        obj instanceof THREE.Line
      ) {
        geometries.push(obj.geometry);
        const m = obj.material;
        if (Array.isArray(m)) materials.push(...m);
        else materials.push(m);
      }
      scene.add(obj);
    };

    // --- Свет -----------------------------------------------------------------
    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(5, 10, 7);
    scene.add(ambient, dirLight);

    // --- Сетка пола (шаг 1 метр, плоскость Y = 0) ------------------------------
    const roomSpan = Math.max(blueprint.config.roomWidth, blueprint.config.roomDepth);
    const gridExtent = blueprint.config.isUnlimited ? 60 : Math.ceil(roomSpan) + 10;
    const grid = new THREE.GridHelper(gridExtent, gridExtent, 0x334155, 0x1e293b);
    grid.position.y = 0;
    addMesh(grid);

    // --- Каркас границ помещения (roomWidth × roomHeight × roomDepth) -----------
    if (!blueprint.config.isUnlimited) {
      const { roomWidth, roomHeight, roomDepth } = blueprint.config;
      const centerY = roomHeight / 2; // центр пола в [0, 0, 0]

      // Полупрозрачные "стены" комнаты.
      const shellGeo = new THREE.BoxGeometry(roomWidth, roomHeight, roomDepth);
      const shellMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(0, centerY, 0);
      addMesh(shell);

      // Видимые рёбра каркаса.
      const edgesGeo = new THREE.EdgesGeometry(shellGeo);
      const edgesMat = new THREE.LineBasicMaterial({
        color: ROOM_EDGE_COLOR,
        transparent: true,
        opacity: 0.9,
      });
      const edges = new THREE.LineSegments(edgesGeo, edgesMat);
      edges.position.copy(shell.position);
      addMesh(edges);
    }

    // --- Траектория: плавная линия по splinePoints -------------------------------
    if (blueprint.splinePoints.length >= 2) {
      const vecs = blueprint.splinePoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.5);
      const sampled = curve.getPoints(Math.max(vecs.length * 16, 64));
      const splineGeo = new THREE.BufferGeometry().setFromPoints(sampled);
      const splineMat = new THREE.LineBasicMaterial({ color: SPLINE_COLOR });
      const splineLine = new THREE.Line(splineGeo, splineMat);
      splineLine.position.y = 0.02; // чтобы линия не Z-fight'ила с сеткой у пола
      addMesh(splineLine);
    }

    // --- Стартовый маркер (первая точка сплайна) ---------------------------------
    const firstPoint = blueprint.splinePoints[0];
    if (firstPoint) {
      const markerGeo = new THREE.SphereGeometry(0.15, 16, 16);
      const markerMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(firstPoint[0], firstPoint[1], firstPoint[2]);
      addMesh(marker);
    }

    // --- Ворота (Подшаг 4.2): П-образные рамки + стрелки входа + номера --------
    const gateCenters: THREE.Vector3[] = [];
    for (const gate of blueprint.gates) {
      const colorHex = gateColor(gate);
      const group = new THREE.Group();
      group.position.set(gate.position[0], gate.position[1], gate.position[2]);
      group.rotation.set(gate.rotation[0], gate.rotation[1], gate.rotation[2]);

      // Объёмная П-образная рамка из труб (радиус GATE_TUBE_RADIUS → ~0.08 м).
      const tubeMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.5,
        metalness: 0.1,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0.25,
      });
      materials.push(tubeMat);
      const halfW = gate.width / 2;
      const halfH = gate.height / 2;
      const addTube = (
        from: [number, number, number],
        to: [number, number, number],
      ) => {
        const a = new THREE.Vector3(...from);
        const b = new THREE.Vector3(...to);
        const dir = new THREE.Vector3().subVectors(b, a);
        const len = Math.max(dir.length(), 1e-6);
        const geo = new THREE.CylinderGeometry(
          GATE_TUBE_RADIUS,
          GATE_TUBE_RADIUS,
          len,
          12,
        );
        const mesh = new THREE.Mesh(geo, tubeMat);
        mesh.position.copy(a).addScaledVector(dir, 0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        geometries.push(geo);
        group.add(mesh);
      };
      // Левая стойка, правая стойка, верхняя перекладина (П-образная рамка).
      addTube([-halfW, -halfH, 0], [-halfW, halfH, 0]);
      addTube([halfW, -halfH, 0], [halfW, halfH, 0]);
      addTube([-halfW, halfH, 0], [halfW, halfH, 0]);

      // 3D-стрелка направления входа: вдоль локальной оси +Z ворот.
      const arrowLen = Math.min(Math.max(gate.width * 0.8, 0.5), 1.2);
      const arrow = new THREE.ArrowHelper(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, 0),
        arrowLen,
        new THREE.Color(colorHex).getHex(),
        arrowLen * 0.35,
        arrowLen * 0.22,
      );
      group.add(arrow);

      // Спрайт с номером ворот и типом трюка — над верхним краем рамки.
      const labelLines = [`#${gate.index + 1}`];
      const trick = trickLabel(gate.type);
      if (trick) labelLines.push(trick);
      const label = makeTextSprite(labelLines, colorHex, textures, materials);
      label.position.set(0, halfH + label.scale.y / 2 + 0.25, 0);
      group.add(label);

      scene.add(group);
      gateCenters.push(
        new THREE.Vector3(gate.position[0], gate.position[1], gate.position[2]),
      );
    }

    // --- Режим 3D-линеек (showDimensions): пунктиры между центрами ворот -------
    if (withDimensions) {
      for (let i = 0; i + 1 < gateCenters.length; i++) {
        const gate = blueprint.gates[i];
        const a = gateCenters[i];
        const b = gateCenters[i + 1];
        if (!gate || !a || !b) continue;
        const dist = a.distanceTo(b);
        if (dist < 1e-6) continue;

        const lineGeo = new THREE.BufferGeometry().setFromPoints([a, b]);
        const lineMat = new THREE.LineDashedMaterial({
          color: DIMENSION_COLOR,
          dashSize: 0.25,
          gapSize: 0.15,
          transparent: true,
          opacity: 0.9,
        });
        const dashed = new THREE.Line(lineGeo, lineMat);
        dashed.computeLineDistances(); // обязательно для LineDashedMaterial
        addMesh(dashed);

        const distLabel = makeTextSprite(
          [`${gate.distanceToNextStraight.toFixed(1)} м`],
          DIMENSION_COLOR,
          textures,
          materials,
        );
        distLabel.position.copy(a).lerp(b, 0.5);
        distLabel.position.y += 0.3;
        addMesh(distLabel);
      }
    }

    // --- Цикл анимации -------------------------------------------------------------
    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // --- Адаптация под размер контейнера (ResizeObserver) ---------------------------
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // --- Очистка при размонтировании / смене blueprint -------------------------------
    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      scene.clear();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [blueprint]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative' }}
      aria-label="3D viewport"
      data-show-dimensions={showDimensions ? 'true' : 'false'}
    />
  );
}
