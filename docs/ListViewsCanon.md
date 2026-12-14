# Канон списочных представлений

Канон списочных представлений BusinessUI. Эталоны: `app-contacts` (Контакты),
`app-contracts` (Договоры), `app-counterparties` (Контрагенты), `app-companies`
(Компании), `app-employees` (Сотрудники), `app-reminders` (Напоминания).
Определяет, как строить списочный view реестра: режимы, фильтры, колонки,
действия, подтверждения. Общие компоненты (`app-data-grid`, `app-data-table`,
`app-cards-table`, `app-filter-bar`, `app-segmented-switch`, `app-confirm-dialog`)
заморожены: канон использует их канонические хуки, не правит их.

## 1. Анатомия страницы

Порядок блоков (каждая списочная страница строится одинаково):

1. `app-page-header` — caption, subtitle, иконка в слоте `icon`.
2. `app-kpi-strip` + `app-metric-card` — итоги; клик по карточке KPI включает
   соответствующий фильтр, KPI считает по отфильтрованному периметру.
3. `controls-row`: слева `mode-row` (сегментированный переключатель режимов +
   кнопка «Фильтр»), справа дополнительные инструменты view.
4. `app-filter-bar` — панель фильтров (скрыта по умолчанию; показывает кнопка
   `app-toggle-button` с `iconFilter`).
5. Представление (Таблица / Карточки) или `app-empty-state` при пустом наборе.
6. Модалки создания/редактирования и `app-confirm-dialog` подтверждений.

## 2. Режимы

- Режимы реестра: `cards | table` — **«Карточки», «Таблица»**; «Карточки» —
  первый пункт и режим по умолчанию.
- Переключатель — `app-segmented-switch size="sm"`.
- Режим — состояние store: persist через `store.viewModeFor(view) ?? 'cards'` и
  `store.setViewMode(view, mode)`; переключение сбрасывает страницу
  (`setActivePage(1, false)`).
- Смены режимов, фильтров и страницы живут в store, view их подписывает при
  синхронизации (reload/возврат из модалки сохраняет состояние).

## 3. Фильтры

- Панель — `app-filter-bar` (search + entity-фильтры + `show-reset`), гейтится
  флагом `filterVisible` (default false). Значения фильтров — объект в store
  (`setXFilter(patch)`, `resetXFilter()`), фильтрация считается по нему.
- Кнопка показа панели — `app-toggle-button size="sm"` со start-слотом
  `iconFilter(14)`.

## 4. Rich-клетки колонок

- Общий паттерн: **один рендерер клетки на все режимы**, параметризованный
  классами контейнера: таблица/карточки — классы content-CSS view
  (`*.content.css`: `pt-stack`/`pt-muted` и т. п.), передаваемые через
  `contentStyles` (`app-data-table` additive hook).
- Каждый текстовый/числовой/датный значение клетки — `title` (всплывающая
  подсказка) и канонический тримминг; ссылки-значения — `app-link` default;
  числа — `mono`, выравнивание `align="right"` (колонка), даты — `mono`.
- Колонка «Договор» — номер со ссылкой, полное название не выводить. Ссылки на
  сущности (`app-link route="view/id"`) — переход кликом.

## 5. Таблица (`app-data-table`)

- Колонки `app-table-column` (`label`, `field`, `sortable`, `align`,
  `.cellRender`).
- `key-field="id"`, `page-size="${tablePageSize}"`, `page="${currentPage}"`,
  `locale`, `empty-title`.
- Пагинация: `store.setActivePage(page)`, `store.setTablePageSize(size)`; смена
  страницы — `this.scrollTop = 0`.
- Открытие записи и действия жизненного цикла — явные кнопки в колонке действий
  (колонка не открывает запись кликом по строке); кнопки клетки — `@click` со
  `stopPropagation`.

## 6. Карточки (`app-cards-table`)

- Содержимое карточки — по `docs/CardViewsCanon.md` (`cardRender`-функция view
  либо веб-компонент `app-<entity>-card`); view даёт оболочку и `.cardRender`.
- Канонические props: `.rows`, `.cardRender`, `.contentStyles`,
  `page-size="${cardGridPageSize}"`, `page`, `locale`, `clickable`,
  `key-field="id"`, `empty-title`; события `@card-click`, `@page-change`,
  `@page-size-change`.
- Открытие записи — кнопкой действия (футер карточки / `action="view"`).

## 7. Грид (`app-data-grid`)

- Грид-представления (`app-task-grid`): `app-data-grid` в store-режиме во framed-
  карточке; свой тулбар грида отвечает за bulk-действия, группировку, меню
  колонок и экспорт — view-тулбар не дублирует.
- Сегментированный switch грид-вида — плотность (`standard | compact`):
  `store.setViewMode('grid', …)` + `store.setDensity(…)`; сброс страницы при
  смене.
- Колонки `app-data-grid-column` (`field`, `caption`, `width`, `min-width`,
  `align`, `sortable`, `groupable`, `.template`, `.groupFormatter`); шаблон
  клетки — `dg-stack`, `dg-muted`, `dg-link`, инлайн-стили не плодить.
- Фильтры — `app-filter-bar` view (по канону §3).
- Встраиваемый грид в диалоге — виртуальный режим без пагинации: `hide-toolbar`
  + `hide-footer`, данные порциями по инфинити-скроллу; диалог строится на
  каноническом `app-modal`; резерв под скроллбар отключается property
  `--grid-scrollbar-gutter: auto` (прецедент: `.modal-data-grid` в
  `app-entity-lookup`).

## 8. Действия

- **Таблица**: колонка действий — `app-action-row size="sm"` + иконные
  `app-button size="sm" variant="icon"` со start-слотом иконки и `title`
  (канон app-contacts). Клик-контейнер со `stopPropagation`.
- **Карточка**: футер по CardViewsCanon (`slot="end"`, иконные кнопки с
  `title`, события карточки).
- **Грид**: bulk-действия и экспорт — тулбар самого грида.
- Названия действий — глагольные фразы («Удалить», «Открыть», «Отметить
  выполненным»).
- RBAC: видимость действия — флаг проп/проверка `store.can(perm)` /
  `store.canInProject(perm, row.projectId)`; создание/удаление сущности
  обязательно парится правом (`crm:company:delete` и т. п.), удаление — всегда
  с подтверждением.

## 9. Подтверждения состояний

- Все изменения состояния записи (смена статуса, удаление) — только через
  `app-confirm-dialog`: `caption` (диалог действия), секция `action` (над чем
  выполняется), секция `result` (ожидаемый результат), `confirmLabel`/
  `cancelLabel`. Удаление — `variant="danger"`, `icon="trash"`.
- Диалог открывает view (`requestConfirm(action, row)` + state), store вызывает
  только в `@confirm`. Прямые store-вызовы из кнопок — запрет.
- Диалог портальный: smoke-замер кнопок искать в портальном `app-modal`, не в
  shadow `app-confirm-dialog`.

## 10. Формы и панели на списочной странице (`app-form-grid`)

- Формы (фильтр-панели, модалки) строятся на `app-form-grid`; каждая строка —
  сетка одинаковых по геометрии полей.
- Boolean-поле делит строку с инпутами → `app-switch size="md"
  frame="transparent" field-label-style="ghost" field-label="…" label="…"`
  (switch рисуется как инпут: label-строка + бокс `control-height-md`, линии
  строк совпадают).
- Boolean-поле **единственное в строке** → канонический автономный switch:
  `app-switch size="sm" layout="vertical" label="…"` **без** `frame` и
  `field-label-style` (дефолты `frame="none"`, `field-label-style="none"`).
  Атрибуты строки одиночному полю не назначаются.
- Прецеденты: `app-directory-record-modal`, `app-absence-form`,
  `app-reminder-form`.

## 11. Обязательная проверка

- `tsc --noEmit` и `vite build` чистые.
- Smoke на `http://127.0.0.1:3100` (после правок `.css` dev server
  перезапускается): режимы и persist (reload), дефолт «Карточки», пагинация,
  фильтр скрыт → кнопка показывает, сортировка канон-колонок, каждое изменение
  состояния проходит диалог подтверждения, открытие записи кнопкой действия,
  футеры карточек ряда на одной линии, консоль чистая.
- i18n: новые строки в `ru.ts` и зеркало в `en.ts`; story view;
  components-reference перегенерирован (`npm run docs:components`).
