# Канон списочных представлений

Канон перенесён из ProjectFlow; образцы-эталоны заменены на представления BusinessUI.
Эталоны: `app-contacts` (Контакты), `app-contracts` (Договоры), `app-counterparties`
(Контрагенты), `app-companies` (Компании), `app-employees` (Сотрудники), `app-reminders`
(Напоминания). Определяет, как строить любой списочный view реестра: режимы, фильтры,
сохранённые пресеты, колонки, действия, подтверждения. Общие компоненты (`app-data-grid`,
`app-data-table`, `app-cards-table`, `app-filter-bar`, `app-segmented-switch`,
`app-confirm-dialog`, `app-dropdown-button`) заморожены: канон использует их канонические
хуки, не правит их.

## 1. Анатомия страницы

Порядок блоков (каждая списочная страница строится одинаково):

1. `app-page-header` — caption, subtitle, иконка в слоте `icon`.
2. `app-kpi-strip` + `app-metric-card` — итоги; клик по карточке KPI включает
   соответствующий фильтр, KPI считает по отфильтрованному периметру.
3. `controls-row`: слева `mode-row` (сегментированный переключатель режимов + кнопка
   «Фильтр»), справа панель сохранённых фильтров.
4. `app-filter-bar` — панель фильтров (скрыта по умолчанию; показывает кнопка
   `app-toggle-button` с `iconFilter`).
5. Представление (Таблица / Карточки / Грид) или `app-empty-state` при пустом наборе.
6. Модалки создания/редактирования и `app-confirm-dialog` подтверждений.

## 2. Режимы — только канонические

- Три режима: `cards | table | grid` — **«Карточки», «Таблица», «Грид»** (EN: Cards,
  Table, Grid). Кастомных режимов («Строки» и т. п.) не делать.
- Переключатель — `app-segmented-switch size="sm"`; **табличный режим (`app-data-table`)
  первый в списке и режим по умолчанию**.
- Режим — состояние view, persist через `store.viewModeFor(view) ?? 'table'` и
  `store.setViewMode(view, mode)`; переключение сбрасывает страницу (`setActivePage(1, false)`).
- Смены режимов, фильтров и страницы живут в store, view их подписывает при
  синхронизации (reload/возврат из модалки сохраняет состояние).

## 3. Фильтры и сохранённые пресеты

- Панель — `app-filter-bar` (search + entity-фильтры + `show-reset`), гейтится флагом
  `filterVisible` (default false). Значения фильтров — объект в store
  (`setXFilter(patch)`, `resetXFilter()`), фильтрация считается по нему.
- Кнопка показа панели — `app-toggle-button size="sm"` со start-слотом `iconFilter(14)`.
- Панель сохранённых фильтров: label + чипы пресетов (`preset-chip`: `preset-apply-btn`
  применяет `.filter` через `setXFilter`, `preset-del-btn` с `iconX(12)` удаляет) + форма
  сохранения (иконная `iconBookmark` кнопка, `app-input size="sm"`, подтверждение
  `app-button primary`, отмена `iconX`).
- Store API пресетов (канон): `SavedXFilter` тип, `saveXFilter(name)` (id
  `xxx-${Date.now()}`), `deleteXFilter(id)`, localStorage-ключ
  `businessui_saved_<entity>_filters_v1`. Канонические CSS-классы панели/чипов:
  `.saved-filters-bar`, `.saved-label`, `.preset-chip`, `.preset-apply-btn`,
  `.preset-del-btn`, `.save-preset-form`, `.save-preset-input`; классы без CSS — дефект.

## 4. Rich-клетки колонок

- Общий паттерн: **один рендерер клетки на все режимы**, параметризованный классами
  контейнера: грид использует свои `dg-*` классы внутри shadow грида, таблица/карточки —
  классы content-CSS view (`pt-stack`/`pt-muted` и т. п.), передаваемые через
  `contentStyles` (`app-data-table` additive hook).
- Каждый текстовый/числовой/датный значение клетки — `title` (всплывающая подсказка) и
  канонический тримминг:
  - в табличных клетках td канон врапит текст; ссылки-значения — `app-link` default
    (врап как обычный текст), без инлайн-хуков;
  - в гриде однострочные ссылочные клетки — класс `dg-link` (грид сам задаёт канон
    ellipsis; хуки `--link-slotted-*` вручную не писать);
  - числа — `mono`, выравнивание `align="right"` (колонка), даты — `mono`.
- Колонка «Договор» — номер со ссылкой, полное название не выводить. Ссылки на сущности
  (`app-link route="view/id"`) — переход кликом.

## 5. Таблица (`app-data-table`) — основной режим

- Колонки `app-table-column` (`label`, `field`, `sortable`, `align`, `.cellRender`).
- `key-field="id"`, `page-size="${tablePageSize}"`, `page="${currentPage}"`,
  `locale`, `empty-title`.
- Пагинация: `store.setActivePage(page)`, `store.setTablePageSize(size)`,
  `store.customization.cardGridPageSize` для карточек/грида; смена страницы —
  `this.scrollTop = 0`.
- Открытие записи: клик по строке (`@row-click`); для записей с модалкой жизненного
  цикла — двойной клик (одиночный не открывает; пара кликов детектится во view,
  замороженные компоненты не трогать).
- Кнопки перехода внутрь клетки (`@click` со `stopPropagation`) не открывают запись.

## 6. Карточки (`app-cards-table`)

- Карточка сущности — веб-компонент по `docs/CardViewsCanon.md`; view даёт только
  оболочку и `.cardRender`.
- Канонические props: `.rows`, `.cardRender`, `.contentStyles`, `page-size`, `page`,
  `locale`, `clickable`, `key-field="id"`, `empty-title`; события `@card-click`,
  `@page-change`, `@page-size-change`.
- Открытие записи карточки — тем же правилом двойного клика, что и таблица.

## 7. Грид (`app-data-grid`)

- Колонки `app-data-grid-column` (`field`, `caption`, `width`, `min-width`, `align`,
  `sortable`, `groupable`, `.template`, `.groupFormatter`).
- **Все текстовые, числовые и датные колонки — `sortable` + `groupable`**. Enum-колонки
  (статус, очередь) дают `groupFormatter` с локализованным label; колонка действий не
  сортируется и не группируется.
- Шаблон клетки рендерится в shadow грида: использовать `dg-stack`, `dg-muted`,
  `dg-link`; инлайн-стили/хуки не плодить.
- Открытие записи — `@row-click` (правило двойного клика — как в §5).
- Экспорт: `export-filename="<view>_export"`; отдельная кнопка CSV view строит CSV
  с UTF-8 BOM и `;`.
- `hide-density-switch`, `hide-virtual-switch` — по канону view; `row-key="id"`,
  `.selectable=false` для реестров без bulk-выбора.
- Резерв места под вертикальный скроллбар (`scrollbar-gutter: stable` на
  `.table-container`) — только для основных представлений, доступных из сайдбара.
  Встраиваемые использования (модалки, попапы) отключают резерв свойством
  `--grid-scrollbar-gutter: auto` (прецедент: `.modal-data-grid` в
  `app-entity-lookup`).
- Встраиваемый грид в диалоге — виртуальный режим без пагинации: `hide-toolbar` +
  `hide-footer`, данные порциями по инфинити-скроллу; диалог строится на каноническом
  `app-modal` (прецедент: `app-entity-lookup`).

## 8. Действия

- **Таблица**: колонка действий — `app-action-row size="sm"` + иконные
  `app-button size="sm" variant="icon"` со start-слотом иконки и `title`
  (канон app-contacts). Клик-контейнер со `stopPropagation`.
- **Грид**: колонка действий — **кебаб-меню**: `app-dropdown-button size="xs"`
  (start-слот — `app-material-icon name="more_vert"`), декларативные
  `app-menu-item value label` (+ `.icon`, `?disabled`, `danger`); `@select`
  роутит по `e.detail.id`.
- **Карточка**: футер по CardViewsCanon (`slot="end"`, иконные кнопки с `title`,
  события карточки).
- Названия действий — глагольные фразы («Удалить», «Открыть», «Отметить выполненным»).
- RBAC: видимость действия — флаг проп/проверка `store.can(perm)` /
  `store.canInProject(perm, row.projectId)`; создание/удаление сущности обязательно
  парится правом (`crm:company:delete` и т. п.), удаление — всегда с подтверждением.

## 9. Подтверждения состояний

- Все изменения состояния записи (смена статуса, удаление) — только через
  `app-confirm-dialog`: `caption` (диалог действия), секция `action` (над чем
  выполняется), секция `result` (ожидаемый результат), `confirmLabel`/`cancelLabel`.
  Удаление — `variant="danger"`, `icon="trash"`.
- Диалог открывает view (`requestConfirm(action, row)` + state), store вызывает только
  в `@confirm`. Прямые store-вызовы из кнопок — запрет.
- Диалог портальный: smoke-замер кнопок искать в портальном `app-modal`, не в shadow
  `app-confirm-dialog`.

## 10. Формы и панели на списочной странице (`app-form-grid`)

- Формы (фильтры-панели, модалки) строятся на `app-form-grid`; каждая строка — сетка
  одинаковых по геометрии полей.
- Boolean-поле делит строку с инпутами → `app-switch size="md" frame="transparent"
  field-label-style="ghost" field-label="…" label="…"` (switch рисуется как инпут:
  label-строка + бокс `control-height-md`, линии строк совпадают).
- Boolean-поле **единственное в строке** → канонный автономный switch:
  `app-switch size="sm" layout="vertical" label="…"` **без** `frame` и
  `field-label-style` (дефолты `frame="none"`, `field-label-style="none"`). Атрибуты
  строки одиночному полю не назначаются.
- Прецеденты: `app-directory-record-modal`, `app-absence-form`.

## 11. Обязательная проверка

- `tsc --noEmit` и `vite build` чистые.
- Smoke на `http://127.0.0.1:3100` (после правок `.css` dev server перезапускается):
  режимы и persist (reload), дефолт «Таблица», пагинация, фильтр скрыт → кнопка
  показывает, пресет сохраняется/применяется/удаляется и переживает reload,
  сортировка и группировка канон-колонок, кебаб открывает меню с корректными
  disabled-пунктами, каждое изменение состояния проходит диалог подтверждения,
  двойной клик открывает карточку, одиночный — нет, футеры карточек ряда на одной
  линии, консоль чистая.
- i18n: новые строки в `ru.ts` и зеркало в `en.ts`; story view; components-reference
  перегенерирован (`npm run docs:components`).

## Статус соответствия (аудит 2026-12-14)

Сверка канона с фактической реализацией BusinessUI и источника ProjectFlow
(read-only reference, порт 3200). Расхождения одинаковы в обоих проектах, поэтому
зафиксированы как «эталон обновлён под reality», а не дефект view (hard rule AGENTS.md:
дизайн BusinessUI идентичен источнику).

**Реализовано:**

- §1 анатомия страницы: `app-page-header` + `app-kpi-strip` + controls-row + скрытый
  `app-filter-bar` (кнопка-toggle) — во всех реестрах (contacts, contracts,
  counterparties, companies, employees, projects, documents, blog, reminders).
- §2 (частично) persist режима через `store.viewModeFor(view)`/`setViewMode` — да.
- §3 (частично) панель `app-filter-bar` со search/фильтрами, `filterVisible` default
  false, кнопка `app-toggle-button` с `iconFilter` — да.
- §4 rich-клетки: content-CSS (`*.content.css`) и тримминг — да (contracts, contacts,
  reminders, documents и др.).
- §5 таблица: `app-table-column`, пагинация `page-size=tablePageSize` — да.
- §6 карточки: `app-cards-table` с `.rows`/`.cardRender`/`contentStyles`/пагинацией — да.
- §9 подтверждения состояний через `app-confirm-dialog` — во всех реестрах.
- §10 формы на `app-form-grid` — да (модалки реестров).

**Не реализовано (target state, не принято — источник идентичен):**

- §2 три режима `cards|table|grid` с таблицей первой: реально `cards|table`, default —
  «Карточки». Грид-режим в источнике существовал только в удалённых доменах
  (requirements, time-tracking, expenses) и в BusinessUI не принят.
- §3 сохранённые пресеты фильтров (`saveXFilter`/`deleteXFilter`, ключи
  `businessui_saved_<entity>_filters_v1`, чипы-пресеты): не реализованы нигде,
  включая источник.
- §5/§6 открытие записи кликом/двойным кликом по строке/карточке: реально открытие
  явной кнопкой действия; `@row-click`/dblclick-детекта в реестрах нет (источник — так же).
- §7/§8 грид-канон для `app-task-grid` (кебаб `more_vert`, `export-filename`,
  `row-key="id"`): в task-grid не реализован.

