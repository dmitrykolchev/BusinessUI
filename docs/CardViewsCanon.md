# Канон карточек для карточных представлений

Записано по решению Заказчика (30.11–01.12.2026). Определяет, как делать карточки сущностей
в карточных представлениях (реестры, центры, списки). Карточка сущности — **веб-компонент**,
а не разметка внутри view. Образцы-эталоны: `app-contract-card`, `app-ip-card`,
`app-contact-card`, `app-author-card`, `app-trademark-card`, `app-integration-process-card`,
`app-report-card`.

## 1. Карточка = веб-компонент

- Одна карточка сущности — один компонент `app-<entity>-card` в
  `src/components/common/app-<entity>-card/` (`.ts` + `.css` + `.story.ts`).
- Компонент отвечает только за **содержимое** карточки: identity-плитка, имя, бейджи,
  KPI-табло, футер. Он складывает свои блоки в колонку с канонным зазором
  `gap: var(--card-gap, 0.9rem)`.
- View отвечает за **оболочку**: сетку и рамку карточки (фон surface, border 1px
  `--border-subtle`, радиус `--radius-lg`, паддинги, hover, cursor). Оболочка — div-обёртка
  в CSS view (`.process-card`, `.report-card`), внутри неё компонент.

## 2. Равная высота ряда — чистым CSS

- Сетка view: `display: grid` + `align-items: stretch` (ряд растягивает карточки до одинаковой
  высоты).
- Компонент: `:host { display: flex; flex-direction: column; flex: 1 }`.
- Всё, что должно быть прижато к низу (KPI-табло, футер), получает `margin-top: auto` —
  футеры карточек ряда встают на одну линию. Никаких JS-измерений, ResizeObserver и
  компенсаторов.
- Identity-ряд карточки (эмблема/иконка + блок имён): `align-items: flex-start`. Эмблема
  `app-entity-emblem` и иконная плитка прижимаются к верхней границе контейнера, а не центрируются
  по блоку имён: высота заголовка от карточки к карточке разная, при центрировании иконка
  «скачет». Все карточки канона следуют этому правилу.

## 3. Футер — только `app-card-footer`

- Футер карточки — общий компонент `app-card-footer`, прижатый к низу
  (`margin-top: auto` на элементе футера внутри компонента).
- Действия в слоты: `slot="end"` — кнопки (икончные `variant="icon"` с `title`,
  `action="view"` для открытия), `slot="start"` — подписи/бейджи/подсказки.
- Действия делегируются потребителю событиями `CustomEvent` (`bubbles: true,
  composed: true`) с detail `{ entity }`: например `open-process`, `sync-process`,
  `toggle-stub`, `stop-process`, `open-report`. View слушает события на оболочке карточки
  и вызывает store (confirm-диалоги — в view).
- RBAC-флаг показывается пропом (`can-manage`), решения о действиях принимает view.

## 4. Имя карточки — ссылка `app-link` с `route`

- Название сущности — `app-link` с property `route` (реальный `<a href="#/view/id">`):
  навигация кликом, клавиатурой, средней кнопкой, историей. Клик по кнопкам футера не
  открывает страницу (`stopPropagation`).
- Текст ссылки прижимается к левому краю: `--link-padding: 0`, `--link-text-align` по
  умолчанию `start`.

## 5. `app-section-card` — не для карточек сущностей

`app-section-card` — контейнер логических секций view. Её тело в shadow DOM — блочный
контейнер: слоты не растягиваются flex-ом, KPI-табло нельзя прижать к футеру, ряд сетки
не растягивает внутреннюю рамку. Карточка сущности строится по канону выше; каркас и рамка
карточки — в оболочке view.

## 6. Обязательная проверка

- `tsc --noEmit` и `vite build` чистые.
- Smoke: все карточки ряда одной высоты, футеры на одной линии (замер
  `getBoundingClientRect`), события открывают нужные view/диалоги, RBAC-роль без manage
  видит только разрешённые действия, консоль чистая.
- Stories (`Common/<Entity>Card`) зарегистрированы в Storybook; reference перегенерирован
  (`node scripts/components-reference/scan.mjs && node scripts/components-reference/generate.mjs`).
