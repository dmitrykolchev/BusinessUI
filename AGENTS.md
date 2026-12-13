# AGENTS.md — BusinessUI

## What this project is

BusinessUI is a **template project** copied from `E:\web design\ProjectFlow\src\frontend`
(the full ProjectFlow app). It keeps the base modules and general business functions,
with finance/planning features stripped out.

**Kept:** companies, employees, counterparties, contacts, contracts; chat + presence,
blog, knowledge base, documents/files, reminders, projects & tasks (basic TODO level),
calendar with internal modes «Расписание / Отсутствия и доступность / Производственный
календарь»; system views: activity log, Storybook, Material Symbols, Design Tokens,
Settings, Interface Settings (Настройки интерфейса), Profile, access control.

**Removed (do not reintroduce):** invoices, payments, expenses, calculations, time
tracking, Gantt, analytics, requirements, sprints, decomposition, forms, print, heatmap.
Projects/tasks stay at the most basic level: no finance, no planning.

**Known leftovers (owner decision 2026-12-13: keep as-is):** the base `app-gantt` component
and the «Gantt» tab in project detail (plain task timeline over `projectTasks`, no
planning data; typed via `Sprint`/`SprintMode` in `types/index.ts` and
`store.getProjectSprints`) are still there — they stay in their base state: do not extend
them with planning features and do not remove them. Scattered unused i18n strings about the
removed domains (time/expense fields, calculations, invoices) also remain — the ru/en
files have inconsistent indentation in places, so clean those by hand when touching
nearby sections.

## Hard rules

1. **Never modify the source project** `E:\web design\ProjectFlow\src\frontend`. It is a
   read-only reference. The BusinessUI dev server runs on port 3100, the source app for
   visual comparison on port 3200.
2. **Design must stay identical to the source.** Do not replace native `<button>` with
   `app-button` (native buttons are rectangular, `app-button` renders square) and do not
   restyle components beyond removing deleted features' UI.
3. **Do not add finance/planning UI back** — no time entries, expenses, requirement
   links, task-to-task dependencies, sprint selectors, invoice/payment/calculation
   sections, billing schedule.
4. Files use **LF line endings**.

## Commands

The frontend project lives in `E:\web design\BusinessUI\src\frontend` (the git repo root is
`E:\web design\BusinessUI`; source code is under `src\frontend\src`).

```powershell
Set-Location "E:\web design\BusinessUI\src\frontend"
.\node_modules\.bin\tsc.cmd --noEmit    # type check ("lint")
.\node_modules\.bin\vite.cmd build      # production build
.\node_modules\.bin\vite.cmd --port 3100 --host 127.0.0.1   # dev server
npm test                                                   # unit tests (Vitest + happy-dom)
npm run test:e2e                                           # Playwright smoke (Chromium, reuses :3100 locally)
```

CI (`.github/workflows/ci.yml`) runs sequential gates on pushes to `master` and on PRs:
typecheck + build, docs-drift (`npm run docs:components` + `git diff --exit-code -- docs/`),
unit tests (`npm test`, incl. `src/i18n/i18n-sync.test.ts`), and a Playwright smoke job
(`npx playwright install --with-deps chromium` + `npx playwright test`, 1 retry in CI).

Run `tsc --noEmit` and `vite build` after every batch of edits. `tsconfig.json` has no
`noUnusedLocals`, so dead code compiles — remove dead code for cleanliness, not to fix
errors.

## Architecture

- **Lit 3 + Vite + TypeScript**, Web Components with shadow DOM. No framework/router
  library; navigation is state-driven.
- `src/state/store.ts` — single monolithic store (state, permissions, subscribe).
  Views mutate store state; components subscribe via `store.subscribe(...)`.
- `src/mock-data.ts` — demo seed data. Login: `e.smirnova@projectflow.dev / demo1234`
  (editor, no 2FA); admin `a.morozov@projectflow.dev / ProjectFlow!2026` needs TOTP.
- `src/app-root.ts` — shell: sidebar, `VIEW_LOADERS: Record<ActiveView, () => Promise<unknown>>`,
  render switch per view, sidebar select handler. Removed views keep stub loaders
  `() => Promise.resolve()` where their `ActiveView` keys remain.
- Settings are split across two views: «Настройки» (`settings`, `#/settings` — density,
  default view, sidebar groups, pagination, AI endpoint/budget, backup)
  and «Настройки интерфейса» (`interface-settings`, `#/interface-settings` — theme mode,
  base colors of the active theme, background palette & custom color, accent color;
  component `app-interface-settings/`).
  The interface-settings page is not in the sidebar: it opens from the header theme
  split-button menu (last item «Настройка интерфейса…», separated by a menu divider) and
  shares the `system:settings:view` permission with «Настройки» in `canViewNavTarget`.
- `src/domain/navigation.ts` — `VIEW_SEGMENTS` (view → URL hash segment).
- `src/domain/rbac.ts` — `canViewNavTarget` per view.
- `src/types/index.ts` — all shared types incl. `ActiveView`.
- `src/i18n/ru.ts` defines `TranslationType`; `en.ts` must mirror its shape. UI strings
  live under `viewTexts`, navigation labels under `navigation`.
- Components: `src/components/common/` (shared widgets + modals, one folder per
  component with a sibling `.css`), `src/components/views/` (page components,
  `app-<name>/`), `src/components/layout/`, `src/components/dashboard/`.
- `docs/` at the repo root: `CardViewsCanon.md` / `ListViewsCanon.md` — layout canons
  (cards and list views; эталоны — компоненты BusinessUI), plus the generated component
  reference (`components.json` + `WebComponentsReference.md`, `npm run docs:components`
  in `src/frontend`; коммитить вместе с изменениями кода).

## Editing conventions

- **Multi-line string surgery** is most reliable via Node `.mjs` scripts in
  `E:\TEMP\opencode\` using exact-string markers (`indexOf`/`slice`); verify each marker
  is found before removing. PowerShell here-strings with backticks/`${` fail on this
  codebase.
- When deleting a UI block, remove its **call site** first, then the helper function
  definitions, then the consts that became unused. Function defs referenced elsewhere
  must stay (they compile as dead code).
- Calendar modes are internal: sidebar has only «Календарь»; absences/production are
  reached via `store.setViewMode('calendar', 'absences' | 'production')` +
  `setActiveView('calendar')` (segmented switch on the page, command palette shortcuts).
- localStorage keys are `businessui_*`; app title/i18n `appName: 'BusinessUI'`.

## Verification after changes

1. `tsc --noEmit` clean, `vite build` succeeds.
2. Browser smoke test of affected views on http://127.0.0.1:3100 (hash routes, e.g.
   `#/project-detail/proj-1`, `#/task-detail/CORE-107`, `#/calendar?mode=production`,
   `#/interface-settings`).
3. Console must be error-free; compare against the source app on 3200 when checking
   visual fidelity.
