/**
 * src/components/Viewport3D.tsx
 * Подшаг 4.1 — базовый 3D-вьюпорт Three.js по TrackBlueprint.
 *
 * Рендерит: тёмно-графитовый фон, сетку пола (шаг 1 м), полупрозрачный
 * каркас границ помещения (если !isUnlimited) и плавную линию траектории
 * по splinePoints. OrbitControls + ResizeObserver + полный dispose при
 * размонтировании / смене blueprint.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { TrackBlueprint } from '../types/track';

interface Viewport3DProps {
  blueprint: TrackBlueprint;
  showDimensions?: boolean;
}

const BG_COLOR = '#0f172a';
const SPLINE_COLOR = '#38bdf8';
const ROOM_EDGE_COLOR = '#94a3b8';

export default function Viewport3D({ blueprint, showDimensions = false }: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Живой ref на showDimensions: размерные линии появятся в Подшаге 4.2,
  // пересоздавать сцену из-за его переключения не нужно.
  const showDimensionsRef = useRef(showDimensions);
  showDimensionsRef.current = showDimensions;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    void showDimensionsRef.current; // используется в Подшаге 4.2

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
    const addMesh = (obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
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
