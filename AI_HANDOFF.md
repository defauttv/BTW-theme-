# AI_HANDOFF.md — Технический журнал передачи контекста

> Проект: **3D-генератор трасс для FPV-гонок** (точные размеры и чертежи).
> Стек: **Vite + React + TypeScript + Three.js**.
> Разработка идёт по 7 шагам в изолированных AI-чатах через GitHub.
> Каждый агент ОБЯЗАН прочитать этот файл до начала работы и обновить его после завершения своего шага.

---

## Текущий статус

- **Шаг 1 из 7 — ВЫПОЛНЕН.** Каркас Vite + React + TS создан, типы трассы определены, `npm run build` проходит без ошибок (tsc strict + vite build, ✓ built).
- **Подшаг 4.1 — ВЫПОЛНЕН.** Создан базовый 3D-вьюпорт `src/components/Viewport3D.tsx` (пропсы `{ blueprint: TrackBlueprint; showDimensions?: boolean }`): тёмно-графитовый фон `#0f172a`, перспективная камера, `WebGLRenderer` (antialias, ResizeObserver), `OrbitControls`, сетка пола `GridHelper` (шаг 1 м, Y = 0), полупрозрачный каркас границ помещения с рёбрами (`EdgesGeometry` + `LineSegments`) при `!isUnlimited`, плавная циановая линия траектории (`CatmullRomCurve3` по `splinePoints`, `#38bdf8`), стартовый маркер, полный `dispose` геометрий/материалов/рендерера при размонтировании и смене `blueprint`. `src/App.tsx` обновлён: вьюпорт на весь экран (100vw × 100vh) с тестовым `blueprint`.
- **Подшаг 4.2 — ВЫПОЛНЕН (Шаг 4 завершён).** В `Viewport3D.tsx` добавлены: объёмные П-образные ворота из труб (~0.08 м) по каждому `GateData` (`position`/`rotation` строго из данных; цвета: стандартные `#f97316`, трюковые `#a855f7`, стартовые `index === 0` — `#22c55e`), `THREE.ArrowHelper` вдоль локальной оси `+Z` ворот (сторона входа), `THREE.Sprite` с канвас-текстурой над верхним краем каждых ворот (номер `#N` + тип трюка, если не `standard`). При `showDimensions === true` — пунктирные линии `THREE.LineDashedMaterial` между центрами соседних ворот со спрайтами расстояний `${distanceToNextStraight.toFixed(1)} м` посередине. Canvas-текстуры добавлены в dispose-трекинг.
- **Шаг 5 — ВЫПОЛНЕН.** Создана панель настроек `src/components/Sidebar.tsx` (тёмная инженерная тема: фон `#1e293b`, текст `#f8fafc`, ширина 340px, вертикальная прокрутка). Пропсы: `{ config, onChange, showDimensions, onToggleDimensions, blueprint }`. Секции: пресеты дрона (65mm/75mm/2.5"/3.5"/5" → мм + автоподстановка дефолтных ворот 0.8×0.8…1.8×1.8 м) + числовой `droneSizeMm`; слайдер+инпут `gateWidth`/`gateHeight` (шаг 0.1); чекбокс `isUnlimited` + поля `roomWidth`(X)/`roomDepth`(Z)/`roomHeight`(Y) (min 2.5, шаг 0.5); `gateCount` 3–30; переключатель `difficulty` (Новичок/Средний/Про); чекбоксы всех 5 `TrickType` с русскими подписями; чекбокс «Показать 3D-размеры»; кнопка «Сгенерировать новую трассу» (случайный `seed`) + инпут `seed`; инфо-блок: длина круга (`totalLength.toFixed(1) м`), статус валидности, оранжевый блок `warnings`. `src/App.tsx` переписан: компактная шапка (справа — резерв под вкладки «3D / Чертеж» и экспорт из Шагов 6–7), ниже flex-контейнер Sidebar + Viewport3D; состояние `config`/`showDimensions`, `blueprint = useMemo(() => generateTrack(config), [config])` — авепересчёт при любом изменении. Добавлен `src/App.css` (раскладка без Tailwind). Также создан недостающий `src/core/generator.ts` (детерминированный mulberry32-генератор по контракту Шага 2: `generateTrack`, `DRONE_PRESET_MM`, `DEFAULT_GATE_SIZE_M`, `DEFAULT_CONFIG`, `TRICK_LABELS`), т.к. каталога `src/core/` в рабочем дереве не было, а App/Sidebar зависят от него. `src/types/track.ts`, `Viewport3D.tsx`, `README.md` не изменялись. Проверка: `npm run build` — успешно.
- **Подшаг 6.1 — ВЫПОЛНЕН.** Создан `src/components/Blueprint2D.tsx` (пропсы `{ blueprint: TrackBlueprint }`): светлый инженерный лист (белый фон, тёмные линии, контейнер с `overflow: auto`) с главным `<svg id="track-blueprint-svg">` 1100×950. Вид сверху (план X–Z): авто-масштаб px/м (вся комната, а при `isUnlimited` — габариты трассы, с отступами), координатная сетка 1 м, контур помещения (`!isUnlimited`), внешние размерные линии со стрелками `roomWidth` м / `roomDepth` м, траектория по `splinePoints`, отрезки ворот с учётом поворота `rotation[1]` (Y), номера `#N`, стрелки направления пролёта (локальная +Z ворот), выноски `distanceToNextStraight.toFixed(1) м`. Вид сбоку (профиль X–Y, общий масштаб по X с планом): пол `Y = 0`, потолок `Y = roomHeight` (`!isUnlimited`), проекция траектории и ворот, выноски `#N Y = … м` от пола. Штамп справа внизу: проект, класс дрона (`droneSizeMm` мм), габариты ворот, `totalLength.toFixed(1) м`, `seed`, метка `!isValid`. Существующие файлы не изменялись. Проверка: `npm run build` — успешно.
- **Подшаг 6.2 — ВЫПОЛНЕН (Шаг 6 завершён).** `src/components/Blueprint2D.tsx` дополнен инженерной таблицей-спецификацией ворот (`SpecificationTable`, рендерится под SVG-листом как «лист 2»): столбцы № ворот (`index + 1`), тип элемента (`Стандартные` или русское название трюка из `TRICK_LABELS`), координаты центра `(X; Y; Z)` м с точностью 2 знака, Yaw в градусах (`rotation[1]` → deg), габариты `width × height` м, дистанция до следующих ворот «по прямой / по траектории» м (для последних — «финал круга»), мин. зазор до стен м либо `∞` при `isUnlimited`; зебра-строки, цветовые маркеры standard/trick, блок примечаний. `src/App.tsx`: добавлено состояние `activeTab: '3d' | 'blueprint'`, в шапку добавлен переключатель вкладок «3D-сцена / 2D-чертеж» (справа сохранён резерв `app-header-right` под кнопки экспорта Шага 7), рабочая область справа от Sidebar рендерит `Viewport3D` или `Blueprint2D` по активной вкладке. В `src/App.css` добавлены классы `.app-tabs` / `.app-tab` / `.app-tab-active`. `track.ts`, `core/*`, `Viewport3D.tsx`, `Sidebar.tsx`, `README.md` не изменялись. Проверка: `npm run build` — успешно.
- Следующий (финальный) шаг — **7**: экспорт файлов (JSON-конфиг/чертёж, SVG-чертёж, снимок/модель сцены и т.п.).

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
- **Подшаг 4.1 (выполнен):** создан `src/components/Viewport3D.tsx` (базовый 3D-вьюпорт Three.js: сцена `#0f172a`, камера, WebGLRenderer + ResizeObserver, OrbitControls, GridHelper 1 м, каркас комнаты с EdgesGeometry, линия траектории по splinePoints, dispose-очистка), `src/App.tsx` переведён на полноэкранный вьюпорт с тестовым blueprint. Проверка: `npm run build` — успешно. Зависимости не добавлялись (three/@types/three уже в package.json; node_modules установлены через `npm install --no-audit --no-fund`).
- **Подшаг 4.2 (выполнен, Шаг 4 завершён):** `Viewport3D.tsx` дополнен 3D-воротами (THREE.Group с position/rotation из GateData; П-образная рамка из CylinderGeometry-труб ~0.08 м; цвета #f97316 / #a855f7 / #22c55e для стартовых), ArrowHelper вдоль локальной +Z (сторона входа), спрайты номеров и типов трюков из canvas-текстур; режим `showDimensions` — пунктирные LineDashedMaterial между центрами соседних ворот со спрайтами расстояний (`distanceToNextStraight.toFixed(1) м`). Текстуры/материалы/геометрии — в dispose-трекинге. Файлы `src/core/`, `src/types/track.ts`, `README.md` не изменялись. Проверка: `npm run build` — успешно. Следующий шаг — 5 (`src/components/Sidebar.tsx`).

- **Подшаг 6.1 (выполнен):** создан `src/components/Blueprint2D.tsx` — векторный SVG-чертёж 1100×950 (план X–Z + профиль X–Y + штамп; авто-масштаб, сетка 1 м, размерные линии комнаты, ворота с поворотом по Y, номера, стрелки пролёта, дистанции и высоты). Типы/core/вьюпорт/Sidebar/App/README не трогались. Проверка: `npm run build` — успешно. Следующий подшаг — 6.2 (таблица спецификации + вкладки в `App.tsx`).

- **Шаг 5 (выполнен):** создана `src/components/Sidebar.tsx` (панель настроек TrackConfig: пресеты дрона с автоподстановкой размеров ворот, gateWidth/gateHeight, помещение/isUnlimited, gateCount 3–30, difficulty, чекбоксы трюков, showDimensions, regenerate seed, инфо-блок totalLength/isValid/warnings), переписан `src/App.tsx` (шапка + flex Sidebar|Viewport3D, blueprint через useMemo(generateTrack, [config])), добавлен `src/App.css`; восстановлен отсутствовавший `src/core/generator.ts` (детерминированный генератор по контракту Шага 2). Типы/вьюпорт/README не трогались. Проверка: `npm run build` — успешно. Следующий шаг — 6 (`src/components/Blueprint2D.tsx` + вкладки «3D / Чертеж» в шапке).
