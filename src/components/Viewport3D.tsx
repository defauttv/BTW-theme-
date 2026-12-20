/**
 * src/components/Viewport3D.tsx
 * Шаг 4 — 3D-сцена Three.js по TrackBlueprint: комната, ворота с типами,
 * сплайн трассы. Система координат Y-up, единицы — метры (пол y = 0).
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GateData, TrackBlueprint } from '../types/track';

interface Viewport3DProps {
  blueprint: TrackBlueprint;
}

const GATE_COLOR_STANDARD = 0x2563eb;
const GATE_COLOR_TRICK = 0xdc2626;

/** Простая рамка ворот: 4 бруса + стойки к полу у стандартных ворот. */
function buildGateMesh(gate: GateData): THREE.Group {
  const g = new THREE.Group();
  const w = gate.width;
  const h = gate.height;
  const bar = Math.max(0.05, w * 0.07);
  const mat = new THREE.MeshStandardMaterial({
    color: gate.type === 'standard' ? GATE_COLOR_STANDARD : GATE_COLOR_TRICK,
    roughness: 0.5,
    metalness: 0.1,
  });

  // Рама проёма (центр рамки в позиции ворот).
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + bar * 2, bar, bar), mat);
  top.position.set(0, h / 2, 0);
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w + bar * 2, bar, bar), mat);
  bottom.position.set(0, -h / 2, 0);
  const left = new THREE.Mesh(new THREE.BoxGeometry(bar, h, bar), mat);
  left.position.set(-w / 2, 0, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(bar, h, bar), mat);
  right.position.set(w / 2, 0, 0);
  g.add(top, bottom, left, right);

  // Тонкая «плоскость проёма» для читаемости ориентации.
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      color: gate.type === 'standard' ? GATE_COLOR_STANDARD : GATE_COLOR_TRICK,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
    }),
  );
  g.add(plane);

  g.position.set(gate.position[0], gate.position[1], gate.position[2]);
  g.rotation.set(gate.rotation[0], gate.rotation[1], gate.rotation[2]);
  return g;
}

export default function Viewport3D({ blueprint }: Viewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const { config, gates, splinePoints } = blueprint;
    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);

    const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 500);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    // Свет.
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(6, 12, 8);
    scene.add(dir);

    // Комната (пол + стены-каркас). Пол всегда на y = 0.
    const roomW = config.isUnlimited ? 60 : config.roomWidth;
    const roomD = config.isUnlimited ? 60 : config.roomDepth;
    const roomH = config.isUnlimited ? 25 : config.roomHeight;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    scene.add(floor);

    const grid = new THREE.GridHelper(Math.max(roomW, roomD), Math.round(Math.max(roomW, roomD)), 0x475569, 0x334155);
    grid.position.y = 0.01;
    scene.add(grid);

    if (!config.isUnlimited) {
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(roomW, roomH, roomD)),
        new THREE.LineBasicMaterial({ color: 0x64748b }),
      );
      edges.position.set(0, roomH / 2, 0);
      scene.add(edges);
    }

    // Ворота.
    for (const gate of gates) {
      scene.add(buildGateMesh(gate));
    }

    // Слайн трассы.
    if (splinePoints.length >= 2) {
      const pts = splinePoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 200, 0.05, 8, true),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      );
      scene.add(tube);
    }

    // Камера: вид на комнату целиком.
    camera.position.set(roomW * 0.9, roomH * 1.4, roomD * 1.4);
    controls.target.set(0, roomH * 0.35, 0);
    controls.update();

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      const w = mount.clientWidth || width;
      const h = mount.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [blueprint]);

  return <div ref={mountRef} style={{ width: '100%', height: '100%', minHeight: 420 }} />;
}
