/**
 * src/utils/exporters.ts
 * Утилиты экспорта/импорта трассы (Подшаг 7.1).
 *
 * Система координат — Y-up, единицы — МЕТРЫ (контракт из src/types/track.ts).
 * Экспортируемые функции:
 *   - exportBlueprintSVG  — скачивание 2D-чертежа (#track-blueprint-svg) как .svg
 *   - exportBlueprintPNG  — растеризация 2D-чертежа в .png (масштаб ×2, белый фон)
 *   - exportTrackOBJ      — сборка временной THREE.Group (рамки ворот + контур пола)
 *                           и экспорт в .obj через OBJExporter
 *   - exportTrackJSON     — скачивание TrackBlueprint как форматированного .json
 *   - importTrackJSON     — чтение .json файла с проверкой контракта TrackBlueprint
 */

import * as THREE from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import type { GateData, TrackBlueprint } from '../types/track';

/* ------------------------------------------------------------------ */
/* Вспомогательные функции                                             */
/* ------------------------------------------------------------------ */

/** Скачивание произвольного Blob на диск под заданным именем. */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Освобождаем object URL асинхронно (после старта загрузки).
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Возвращает SVG-элемент чертежа или null, если вкладка «2D-чертеж» не открыта. */
function getBlueprintSvgElement(): SVGSVGElement | null {
  return document.getElementById('track-blueprint-svg') as SVGSVGElement | null;
}

/**
 * Находит размеры SVG-элемента (ширина/высота из viewBox или габарита в DOM).
 * Fallback — стандартный лист 1200×800.
 */
function getSvgSize(svg: SVGSVGElement): { width: number; height: number } {
  const viewBox = svg.getAttribute('viewBox');
  if (viewBox !== null) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    const w = parts[2];
    const h = parts[3];
    if (w !== undefined && h !== undefined && Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return { width: w, height: h };
    }
  }
  const rect = svg.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return { width: rect.width, height: rect.height };
  }
  return { width: 1200, height: 800 };
}

/* ------------------------------------------------------------------ */
/* 1. Экспорт 2D-чертежа в SVG                                         */
/* ------------------------------------------------------------------ */

/**
 * Сериализует DOM-элемент `#track-blueprint-svg` через XMLSerializer
 * (добавляя xmlns="http://www.w3.org/2000/svg") и скачивает как .svg файл.
 * Если элемент не найден — alert с подсказкой открыть вкладку «2D-чертеж».
 */
export function exportBlueprintSVG(filename = 'fpv-track-blueprint.svg'): void {
  const svg = getBlueprintSvgElement();
  if (svg === null) {
    alert(
      'Не найден элемент 2D-чертежа (#track-blueprint-svg). ' +
        'Сначала откройте вкладку «2D-чертеж» и повторите экспорт.',
    );
    return;
  }

  // Клон не нужен: атрибуты добавляются идемпотентно.
  if (!svg.hasAttribute('xmlns')) {
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const { width, height } = getSvgSize(svg);
  if (!svg.hasAttribute('width')) svg.setAttribute('width', String(width));
  if (!svg.hasAttribute('height')) svg.setAttribute('height', String(height));

  const serialized = new XMLSerializer().serializeToString(svg);
  const withHeader = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${serialized}`;
  downloadBlob(new Blob([withHeader], { type: 'image/svg+xml;charset=utf-8' }), filename);
}

/* ------------------------------------------------------------------ */
/* 2. Экспорт 2D-чертежа в PNG                                         */
/* ------------------------------------------------------------------ */

/**
 * Отрисовывает `#track-blueprint-svg` на временном <canvas> в масштабе ×2
 * (чёткость при печати) на белом фоне и скачивает как .png.
 */
export function exportBlueprintPNG(filename = 'fpv-track-blueprint.png'): void {
  const svg = getBlueprintSvgElement();
  if (svg === null) {
    alert(
      'Не найден элемент 2D-чертежа (#track-blueprint-svg). ' +
        'Сначала откройте вкладку «2D-чертеж» и повторите экспорт.',
    );
    return;
  }

  const scale = 2; // увеличение для чёткости при печати
  const { width, height } = getSvgSize(svg);

  const cloned = svg.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const serialized = new XMLSerializer().serializeToString(cloned);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext('2d');
      if (ctx === null) {
        throw new Error('Canvas 2D context недоступен');
      }
      // Белый фон (иначе PNG получится прозрачным).
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        if (blob !== null) {
          downloadBlob(blob, filename);
        } else {
          alert('Не удалось создать PNG-изображение чертежа.');
        }
      }, 'image/png');
    } catch (err) {
      URL.revokeObjectURL(url);
      alert(`Ошибка экспорта PNG: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    alert('Ошибка загрузки SVG для растеризации в PNG.');
  };
  img.src = url;
}

/* ------------------------------------------------------------------ */
/* 3. Экспорт 3D-трассы в OBJ                                          */
/* ------------------------------------------------------------------ */

/** Толщина профиля рамки ворот, метры. */
const GATE_FRAME_TUBE_RADIUS = 0.05;

/** Строит меш прямоугольной рамки ворот (проём width × height, плоскость XY). */
function buildGateFrameMesh(gate: GateData): THREE.Mesh {
  const halfW = gate.width / 2;
  const halfH = gate.height / 2;
  const t = GATE_FRAME_TUBE_RADIUS;

  // Локальная система ворот: проём в плоскости XY, нормаль вдоль Z.
  const shape = new THREE.Shape();
  shape.moveTo(-halfW - t, -halfH - t);
  shape.lineTo(halfW + t, -halfH - t);
  shape.lineTo(halfW + t, halfH + t);
  shape.lineTo(-halfW - t, halfH + t);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-halfW, -halfH);
  hole.lineTo(halfW, -halfH);
  hole.lineTo(halfW, halfH);
  hole.lineTo(-halfW, halfH);
  hole.closePath();
  shape.holes.push(hole);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: t * 2,
    bevelEnabled: false,
  });
  geometry.translate(0, 0, -t); // центрируем профиль по толщине

  const material = new THREE.MeshStandardMaterial({ color: 0x22cc88 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `gate-${gate.index}`;
  mesh.position.set(gate.position[0], gate.position[1], gate.position[2]);
  mesh.rotation.set(gate.rotation[0], gate.rotation[1], gate.rotation[2]);
  return mesh;
}

/**
 * Собирает временную THREE.Group: 3D-рамки всех ворот (по position/rotation/width/height)
 * + пол комнаты (если !isUnlimited), конвертирует в текст OBJ
 * через OBJExporter и скачивает .obj файл.
 */
export function exportTrackOBJ(blueprint: TrackBlueprint, filename = 'fpv-track-3d.obj'): void {
  const sceneGroup = new THREE.Group();
  sceneGroup.name = 'fpv-track';

  for (const gate of blueprint.gates) {
    sceneGroup.add(buildGateFrameMesh(gate));
  }

  // Контур пола комнаты: OBJExporter пишет только меши, поэтому пол —
  // тонкая горизонтальная пластина на y = 0 (Y-up) + контурная рамка кромки.
  if (!blueprint.config.isUnlimited) {
    const { roomWidth, roomDepth } = blueprint.config;

    const floorGeo = new THREE.BoxGeometry(roomWidth, 0.02, roomDepth);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x444455 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.name = 'room-floor';
    floor.position.set(0, -0.01, 0); // верх пластины строго на y = 0
    sceneGroup.add(floor);

    const hw = roomWidth / 2;
    const hd = roomDepth / 2;
    const outlinePoints = [
      new THREE.Vector3(-hw, 0, -hd),
      new THREE.Vector3(hw, 0, -hd),
      new THREE.Vector3(hw, 0, hd),
      new THREE.Vector3(-hw, 0, hd),
      new THREE.Vector3(-hw, 0, -hd),
    ];
    const outlineGeo = new THREE.BufferGeometry().setFromPoints(outlinePoints);
    const outlineMat = new THREE.LineBasicMaterial({ color: 0x888888 });
    const outline = new THREE.LineSegments(outlineGeo, outlineMat);
    outline.name = 'room-floor-outline';
    sceneGroup.add(outline);
  }

  sceneGroup.updateMatrixWorld(true);

  const exporter = new OBJExporter();
  const objText = exporter.parse(sceneGroup);

  // Освобождаем ресурсы временной сцены.
  sceneGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else {
        mat.dispose();
      }
    } else if (obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });

  downloadBlob(new Blob([objText], { type: 'text/plain;charset=utf-8' }), filename);
}

/* ------------------------------------------------------------------ */
/* 4. Экспорт чертежа в JSON                                           */
/* ------------------------------------------------------------------ */

/** Сериализует TrackBlueprint в форматированный JSON и скачивает файл. */
export function exportTrackJSON(blueprint: TrackBlueprint, filename = 'fpv-track.json'): void {
  const json = JSON.stringify(blueprint, null, 2);
  downloadBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), filename);
}

/* ------------------------------------------------------------------ */
/* 5. Импорт чертежа из JSON                                           */
/* ------------------------------------------------------------------ */

/**
 * Читает File (.json), парсит его и проверяет обязательные поля контракта
 * TrackBlueprint: config, gates, splinePoints.
 * @returns Распарсенный TrackBlueprint.
 * @throws Error, если файл не читается, JSON невалиден или поля отсутствуют.
 */
export function importTrackJSON(file: File): Promise<TrackBlueprint> {
  return new Promise<TrackBlueprint>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const parsed: unknown = JSON.parse(text);

        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('JSON должен содержать объект TrackBlueprint.'));
          return;
        }

        const candidate = parsed as Record<string, unknown>;
        const requiredFields = ['config', 'gates', 'splinePoints'] as const;
        for (const field of requiredFields) {
          if (!(field in candidate)) {
            reject(
              new Error(
                `В импортируемом JSON отсутствует обязательное поле «${field}» ` +
                  `(ожидаются config, gates, splinePoints).`,
              ),
            );
            return;
          }
        }
        if (!Array.isArray(candidate['gates'])) {
          reject(new Error('Поле «gates» должно быть массивом ворот.'));
          return;
        }
        if (!Array.isArray(candidate['splinePoints'])) {
          reject(new Error('Поле «splinePoints» должно быть массивом точек [x, y, z].'));
          return;
        }

        resolve(candidate as unknown as TrackBlueprint);
      } catch (err) {
        reject(
          new Error(
            `Не удалось разобрать JSON: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
      }
    };

    reader.onerror = () => {
      reject(new Error(`Ошибка чтения файла «${file.name}».`));
    };

    reader.readAsText(file, 'utf-8');
  });
}
