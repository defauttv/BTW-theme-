# AI_HANDOFF.md — Технический журнал передачи контекста

> Проект: **3D-генератор трасс для FPV-гонок** (точные размеры и чертежи).
> Стек: **Vite + React + TypeScript + Three.js**.
> Разработка идёт по 7 шагам в изолированных AI-чатах через GitHub.
> Каждый агент ОБЯЗАН прочитать этот файл до начала работы и обновить его после завершения своего шага.

---

## Текущий статус

> ✅ **РАЗРАБОТКА ЗАВЕРШЕНА: все 7 шагов (1–7) полностью выполнены.** Финальная сборка `npm run build` (tsc strict + vite build) проходит без ошибок.

### Шпаргалка по запуску

```bash
npm install   # установка зависимостей (vite, react, three, lucide-react и dev-зависимости)
npm run dev   # запуск дев-сервера Vite (http://localhost:5173)
```

Дополнительно: `npm run build` — production-сборка (tsc + vite build), `npm run preview` — предпросмотр собранного приложения.

- **Шаг 7 из 7 — ПОЛНОСТЬЮ ВЫПОЛНЕН** (подшаги 7.1–7.2): 7.1 — создан `src/utils/exporters.ts` (экспорт/импорт, Y-up, метры); 7.2 — в `src/App.tsx` добавлена компактная панель кнопок в правой части верхней шапки: «Скачать SVG» (`exportBlueprintSVG()`), «Скачать PNG» (`exportBlueprintPNG()`), «Экспорт 3D (.OBJ)» (`exportTrackOBJ(blueprint)`), «Сохранить .JSON» (`exportTrackJSON(blueprint)`), «Загрузить .JSON» (скрытый `<input type="file" accept=".json">`; загруженный `TrackBlueprint` подставляется в состояние и обновляет `config`). Проверка: `npm run build` — успешно.
- **Сборка модулей из веток (финальная интеграция):** удалённые ветки в клоне отсутствуют (`git fetch --all && git branch -r` — пусто; есть только локальные `3d-fpv-track-generator-setup-33a43` и рабочая), поэтому каркас/ядро/типы/экспортёр уже присутствовали из ветки-основы, а недостающие компоненты Шагов 4–6 (`src/components/Viewport3D.tsx`, `src/components/Sidebar.tsx`, `src/components/Blueprint2D.tsx`) восстановлены по контрактам `AI_HANDOFF.md`. `src/App.tsx` сведён к финальному макету: шапка с панелью экспорта + Sidebar | Viewport3D | Blueprint2D (чертёж `#track-blueprint-svg` + таблица спецификации). Финальная проверка: `npm install --no-audit --no-fund && npm run build` — успешно (tsc strict без ошибок, ✓ 41 modules transformed).
- **Шаг 1 из 7 — ВЫПОЛНЕН.** Каркас Vite + React + TS создан, типы трассы определены, `npm run build` проходит без ошибок (tsc strict + vite build, ✓ built).
- **Шаг 2 из 7 — ВЫПОЛНЕН** (подшаги 2.1–2.3): созданы `src/core/math.ts` (математические утилиты), `src/core/collision.ts` (валидация ворот) и `src/core/generator.ts` (базовый генератор `generateTrack`, цикл до 30 попыток, seed = config.seed + attempt * 7919). Тестовая страница в `src/App.tsx` вызывает генератор для 5" дрона и показывает `isValid`, `totalLength`, `warnings`, координаты ворот. `npm run build` — успешно.
- **Шаг 3 из 7 — ВЫПОЛНЕН** (подшаги 3.1–3.2): создан `src/core/tricks.ts` (геометрия трюковых участков по `TrickType`, `buildTrickSegment`); в `src/core/generator.ts` трюковые сегменты встроены в контрольные точки сплайна, воротам назначаются трюковые `GateData.type`, предупреждения попадают в `TrackBlueprint.warnings` без дубликатов. В тестовом конфиге `src/App.tsx` — `tricks: ['slalom', 'powerloop']`. Следующий шаг: **Шаг 4 — `src/components/Viewport3D.tsx`** (3D-сцена Three.js по `TrackBlueprint`: комната, ворота с типами, сплайн).
- **Подшаг 7.1 (выполнен):** создан `src/utils/exporters.ts` (утилиты экспорта/импорта, Y-up, метры): `exportBlueprintSVG`, `exportBlueprintPNG` (canvas, scale = 2, белый фон), `exportTrackOBJ` (временная `THREE.Group` с рамками ворот + пол комнаты при `!isUnlimited`, `OBJExporter` из `three/examples/jsm/exporters/OBJExporter.js`), `exportTrackJSON`, `importTrackJSON(file): Promise<TrackBlueprint>` (проверка полей `config`, `gates`, `splinePoints`). Существующие файлы не изменялись.
- **Подшаг 7.2 (выполнен, финальный):** обновлён только `src/App.tsx` (`track.ts`, `core/*`, `utils/exporters.ts`, `README.md` не менялись; контракт типов не тронут):
  - верхняя шапка (`<header>`): заголовок слева, справа — компактная панель кнопок экспорта/импорта;
  - «Скачать SVG» → `exportBlueprintSVG()`, «Скачать PNG» → `exportBlueprintPNG()` (работают с `#track-blueprint-svg`, при отсутствии элемента показывают подсказку);
  - «Экспорт 3D (.OBJ)» → `exportTrackOBJ(blueprint)`, «Сохранить .JSON» → `exportTrackJSON(blueprint)`;
  - «Загрузить .JSON» → скрытый `<input type="file" accept=".json">` (ref + клик по кнопке); при выборе файла вызывается `importTrackJSON(file)`, загруженный `TrackBlueprint` сохраняется в состояние и `config` обновляется из `bp.config`; ошибки импорта выводятся через alert; input сбрасывается для повторной загрузки того же файла;
  - чертёж: `blueprint = imported ?? generateTrack(config)` (после импорта отображается загруженный чертёж, виден бейдж «Загружен чертёж из .JSON»).
  Проверка: `npm run build` — успешно (tsc strict + vite build без ошибок). **Все 7 шагов завершены.**

---

## Жёсткие правила для всех последующих чатов

1. **Запрет интерактивных CLI-команд.** Никогда не запускать `create-vite`, `npm init` (без флагов), `npx create-react-app` и любые другие генераторы/установщики, зависающие в ожидании ввода. Все конфиги создаются прямой записью файлов. Установка пакетов — только неинтерактивно: `npm install --no-audit --no-fund`.
2. **Система координат — строго Y-up, единицы — МЕТРЫ.**
   - X — ширина комнаты (`roomWidth`),
   - Y — высота от пола (пол: y = 0, потолок: y = `roomHeight`),
   - Z — глубина комнаты (`roomDepth`).
   Никаких смещений центра в пол (пол всегда на y = 0), никаких сантиметров/миллиметров в геометрии сцены (кроме `droneSizeMm`, который хранится в мм намеренно).
3. **Не переписывать готовые модули из прошлых шагов без необходимости.** Типы из `src/types/track.ts` — неизменяемый контракт: при необходимости расширять (новые поля/типы), а не ломать существующие сигнатуры. Перед изменением любого существующего файла — убедиться, что это действительно требуется текущим шагом.
4. **Строгий TypeScript сохранён** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals/Parameters`). Код каждого шага обязан проходить `npm run build` без единой ошибки.
5. После завершения шага агент обязан: проверить сборку, обновить раздел «Текущий статус» и раздел истории шагов в этом файле.

---

## Созданные файлы (Шаг 1)

| Файл | Назначение |
|---|---|
| `package.json` | Зависимости (`react`, `react-dom`, `three`, `lucide-react`) и dev-зависимости (`vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `@types/three`). Scripts: `dev`, `build` (`tsc && vite build`), `preview`. |
| `tsconfig.json` | Строгий режим TS для React + Vite (bundler mode, `jsx: react-jsx`, все строгие флаги). |
| `vite.config.ts` | Минимальная конфигурация Vite с плагином `@vitejs/plugin-react`. |
| `index.html` | Точка входа, контейнер `#root`, подключает `/src/main.tsx`. |
| `src/main.tsx` | Bootstrap React 18 (`createRoot`, `StrictMode`). |
| `src/App.tsx` | Заглушка UI (будет заменена на сцену/панели в следующих шагах). |
| `src/types/track.ts` | **Контракт данных** — см. ниже. |
| `src/core/` | Пустой каталог, зарезервирован под генератор (Шаг 2). |
| `AI_HANDOFF.md` | Этот журнал. |

---

## Контракты из `src/types/track.ts`

- **`DronePreset`** = `'65mm' | '75mm' | '2.5inch' | '3.5inch' | '5inch'` — класс дрона.
- **`TrickType`** = `'powerloop' | 'split-s' | 'dive' | 'slalom' | 'corkscrew'` — трюковые ворота.
- **`Difficulty`** = `'beginner' | 'intermediate' | 'pro'`.
- **`TrackConfig`** — входные параметры генерации: `dronePreset`, `droneSizeMm` (мм!), `gateWidth`/`gateHeight` (м), `roomWidth` (X) / `roomDepth` (Z) / `roomHeight` (Y) (м), `isUnlimited` (бесконечная сцена), `gateCount`, `difficulty`, `tricks: TrickType[]`, `seed` (детерминированный PRNG).
- **`GateData`** — одни ворота: `id`, `index` (0-based порядок на трассе), `type: 'standard' | TrickType`, `position: [x, y, z]` (м, Y-up), `rotation: [rx, ry, rz]` (радианы), `width`/`height` проёма (м), `distanceToNextStraight` (м, по прямой до следующих ворот), `distanceToNextSpline` (м, вдоль сплайна), `wallClearance` (м, минимальный зазор до границ комнаты).
- **`TrackBlueprint`** — итоговый чертёж: `config`, `gates: GateData[]`, `splinePoints: [x,y,z][]` (опорные точки трека), `totalLength` (м, по сплайну), `isValid` (false при нарушении зазоров/нехватке места), `warnings: string[]`.

Правила согласованности, которые должны соблюдать потребители типов:
- Все позиции ворот лежат внутри комнаты: `|x| ≤ roomWidth/2 − wallClearance`, `0 ≤ y ≤ roomHeight`, `|z| ≤ roomDepth/2` (при `isUnlimited: true` ограничения по X/Z снимаются, но y ≥ 0 обязательно).
- `splinePoints[0]` — старт, порядок ворот соответствует порядку их прохождения по сплайну.

---

## Инструкция для следующего агента (Шаг 2 из 7)

**Цель:** создать `src/core/generator.ts` с функцией:

```ts
export function generateTrack(config: TrackConfig): TrackBlueprint;
```

Требования:
1. Использовать только типы из `src/types/track.ts` (не менять их без крайней необходимости).
2. **Детерминированность:** одинаковый `config.seed` → идентичный `TrackBlueprint`. Реализовать собственный seeded PRNG (например, mulberry32) прямо в `generator.ts` — без новых зависимостей.
3. Логика генерации:
   - Разместить `config.gateCount` ворот вдоль траектории (сплайн `splinePoints`) в пределах комнаты (`roomWidth × roomHeight × roomDepth`), центр комнаты по X/Z в `(0, ·, 0)`, пол на `y = 0`.
   - Выбрать тип каждых ворот: `'standard'` или один из `config.tricks`; распределение зависит от `difficulty` (beginner — почти все standard, pro — больше трюков).
   - Для каждых ворот заполнить `distanceToNextStraight`, `distanceToNextSpline` (по дискретизации сплайна) и `wallClearance` (минимум расстояний от габарита ворот до стен/пола/потолка).
   - Масштабировать размеры/расстояния от `droneSizeMm`: чем больше дрон — тем шире проёмы и больше дистанции.
4. Валидация: если ворота не помещаются или зазоры меньше безопасного минимума — `isValid: false` и человекочитаемые строки в `warnings` (на русском или английском, единообразно).
5. Экспортировать также вспомогательные функции/константы при необходимости (например, карту `DRONE_PRESET_MM: Record<DronePreset, number>`).
6. Покрыть логику проверкой: добавить вызов `generateTrack` с тестовым конфигом можно во временном скрипте, но **финальный коммит должен проходить `npm run build` без ошибок**.
7. После завершения — обновить `AI_HANDOFF.md`: статус «Шаг 2 выполнен», список новых файлов, инструкции для Шага 3 (3D-сцена Three.js: рендер комнаты, ворот и сплайна по `TrackBlueprint`).

---

## История шагов

- **Шаг 1 (выполнен):** каркас Vite+React+TS, зависимости установлены (`npm install --no-audit --no-fund`), типы `src/types/track.ts`, журнал создан. Проверка: `npm run build` — успешно (tsc strict + vite build без ошибок).
- **Подшаг 2.1 (выполнен):** создан `src/core/math.ts` — математические утилиты генератора (без новых зависимостей, только `three` и типы из `src/types/track.ts`; контракт типов не менялся). Экспортируемые функции:
  - `createRng(seed: number): () => number` — детерминированный PRNG Mulberry32, числа в `[0, 1)`.
  - `getFlightLimits(config: TrackConfig): FlightLimits` — `{ minTurnRadius, safeMargin, effectiveWidth, effectiveDepth, effectiveHeight }` по `droneSizeMm` и `difficulty` (beginner — большие отступы/радиус, pro — плотнее к стенам); при `isUnlimited === true` — виртуальная площадка 60 × 60 × 25 м.
  - `computeGateRotation(tangent: THREE.Vector3): [number, number, number]` — углы Эйлера (XYZ), разворачивающие локальную ось `+Z` ворот вдоль касательной без завала горизонта (roll = 0; стабильный запасной ориентир для почти вертикальных касательных).
  - `getGateCorners(position, rotation, width, height): THREE.Vector3[]` — 4 мировых угла прямоугольной рамки ворот в Y-up (нижний левый → нижний правый → верхний правый → верхний левый).
  Проверка: `npm run build` — успешно (tsc strict + vite build без ошибок).
- **Подшаг 2.2 (выполнен):** создан `src/core/collision.ts` — валидация трассы (без новых зависимостей; используются `getGateCorners` и `getFlightLimits` из `src/core/math.ts`; контракт типов не менялся). Экспортируется `validateGates(gates: GateData[], config: TrackConfig): { isValid, violations, warnings, wallClearances }`:
  - для каждых ворот проверяются все 4 угла рамки на выход за границы комнаты (X ∈ [-W/2, +W/2], Z ∈ [-D/2, +D/2], Y ∈ [0.05, H]); считается минимальный зазор от углов до ближайшей стены/пола/потолка в `wallClearances` (при `isUnlimited: true` — `999`, ограничения по X/Z/Y-верх снимаются, проверка пола остаётся);
  - каждое нарушение увеличивает `violations` и добавляет предупреждение на русском (дубликаты отсекаются);
  - попарная проверка центров ворот: расстояние < `Math.max(g1.width, g2.width) * 0.9` засчитывается как пересечение (`violations++` + предупреждение);
  - `isValid === (violations === 0)`.
  Проверка: `npm run build` — успешно (tsc strict + vite build без ошибок).
- **Подшаг 2.3 (выполнен):** создан `src/core/generator.ts` — базовый генератор трасс (без новых зависимостей; используются `createRng`, `getFlightLimits`, `computeGateRotation` из `math.ts` и `validateGates` из `collision.ts`; контракт типов не менялся). Экспортируются `generateTrack(config: TrackConfig): TrackBlueprint` и `DRONE_PRESET_MM: Record<DronePreset, number>`:
  - цикл до 30 попыток (attempt = 0..29, seed = `config.seed + attempt * 7919`): контрольные точки упорядочены по кругу (эллипс + шум) внутри безопасных границ (`effectiveWidth/Depth/Height` из `getFlightLimits`), замкнутый `THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.5)`, `gateCount` ворот через равные шаги по сплайну, ориентация по касательной;
  - для каждых ворот считаются `distanceToNextStraight` (по прямой до следующих, последние — к первым), `distanceToNextSpline` (по дискретизации сплайна, 600 сегментов) и `wallClearance` (из `validateGates`); тип ворот — `standard` или трюк из `config.tricks` с долей по `difficulty` (beginner 10% / intermediate 30% / pro 50%), размеры масштабируются от `droneSizeMm`;
  - первая попытка с `isValid === true` возвращается немедленно; иначе возвращается лучший вариант (минимум нарушений) + предупреждение на русском. Детерминированность: одинаковый seed → идентичный чертёж.
  - `src/App.tsx` заменён на тестовую страницу: вызов `generateTrack` для 5" дрона (комната 12 × 8 × 4 м, 6 ворот, intermediate, seed 42), вывод `isValid`, `totalLength`, `warnings` и таблицы координат ворот.
  Проверка: `npm run build` — успешно (tsc strict + vite build без ошибок).
- **Подшаг 3.1 (выполнен):** создан `src/core/tricks.ts` — генерация геометрии трюковых участков (без новых зависимостей; используется `getFlightLimits` из `math.ts` и типы из `types/track.ts`; контракт типов не менялся, существующие файлы шагов 1–2 не изменялись). Экспортируются:
  - `buildTrickSegment(trick: TrickType, anchor: THREE.Vector3, forward: THREE.Vector3, config: TrackConfig): { points: THREE.Vector3[]; gateTypes: TrickType[]; warning?: string }` — возвращает 2–4 опорные точки участка (мировые координаты, Y-up, метры) и типы ворот для них; при нехватке места (`effectiveHeight < gateHeight * 2.5` для split-s/powerloop/dive, либо недостаточные `effectiveWidth`/`effectiveDepth` с учётом `safeMargin` и габарита ворот) — `{ points: [], gateTypes: [], warning }` с понятным сообщением на русском о причине пропуска;
  - геометрия по типам: `split-s` — верхняя точка ~75% высоты, разворот 180°, нижняя точка строго под верхней (2 ворот); `powerloop` — вход внизу + высокая верхняя точка петли над ним по оси Y (2 ворот); `dive` — набор высоты + почти вертикальный спуск вниз (2 ворот); `slalom` — 3 точки со смещением влево-вправо перпендикулярно `forward` (3 ворот); `corkscrew` — 3 точки по спирали с плавным подъёмом по Y (2 ворот); все точки клампятся внутрь безопасной зоны комнаты;
  - интерфейс результата `TrickSegment` (`points`, `gateTypes`, опциональный `warning`).
  Проверка: компилятор TypeScript без ошибок; финальная `npm run build` — успешно.
- **Подшаг 3.2 (выполнен):** обновлён `src/core/generator.ts` — интеграция трюков в генератор (изменён только `generator.ts`; `track.ts`, `math.ts`, `collision.ts`, `tricks.ts`, `README.md` не менялись; контракт типов не менялся):
  - новая внутренняя функция `integrateTrickSegments(points, config, curveSeed)`: вызывается внутри `buildAttempt`, если `config.tricks.length > 0 && config.gateCount >= 4`; для каждого трюка выбирается свободный якорь (максимально удалённый от уже встроенных участков), направление `forward` — хорда орбиты вокруг якоря, геометрия берётся из `buildTrickSegment(trick, anchor, forward, config)`; точки сегмента заменяют контрольные точки сплайна ДО построения `CatmullRomCurve3`, поэтому ворота стоят точно на трюковых точках;
  - лимит ворот: если трюков больше, чем вмещает `gateCount`, берутся первые подходящие (`gatesNeeded <= remaining`), остальные пропускаются с предупреждением на русском;
  - типы ворот: `GateData.type` назначается из `gateTypes` сегмента (иначе `"standard"`; старый вероятностный `pickGateType` остался для `gateCount < 4`); ориентация всех ворот — по касательной сплайна через `computeGateRotation` (стабильна и для почти вертикальных участков `dive`/`powerloop`), валидация `validateGates` проходит;
  - все предупреждения `buildTrickSegment` объединяются с предупреждениями валидации через `Set` (без дубликатов) и попадают в `TrackBlueprint.warnings`.
  - `src/App.tsx`: тестовый конфиг теперь `tricks: ["slalom", "powerloop"]` — в таблице ворот видны трюковые типы и координаты (проверено node-скриптом: isValid=true, powerloop-ворота на разных высотах, детерминированность сохранена).
  Проверка: `npm run build` — успешно (tsc strict + vite build без ошибок).
