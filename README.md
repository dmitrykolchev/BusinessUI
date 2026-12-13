# BusinessUI

A business application template built with **Lit 3 + Vite + TypeScript**. It is a trimmed-down
copy of a full-featured project management app (ProjectFlow): the base modules and general
business functionality are kept, while finance and planning domains are stripped out.

The app is built entirely with native **Web Components and shadow DOM** — no framework and no
router library. Navigation is state-driven, and a single monolithic store owns the application
state with a subscribe/notify mechanism.

## Features

**Business modules:** companies, employees, counterparties, contacts, contracts; chat with
presence; blog; knowledge base; documents and files; reminders; projects and tasks (basic
TODO-level, no planning); calendar with internal modes (Schedule / Absences & Availability /
Production Calendar).

**System views:** activity log, Storybook (144 component stories), Material Symbols browser,
Design Tokens, Settings, Interface Settings, Profile, access control (RBAC).

**Not included (by design):** invoices, payments, expenses, calculations, time tracking, Gantt
charts, analytics, requirements, sprints, task decomposition, forms, print views, heatmaps.

## Tech stack

- [Lit 3](https://lit.dev) — reactive Web Components
- [Vite](https://vite.dev) — dev server and bundler
- TypeScript (strict, no `noUnusedLocals`)
- Custom element design system: one folder per component under `src/components/`
  (`common/`, `views/`, `layout/`, `dashboard/`), styles in sibling `.css` files
- i18n: Russian and English (`src/i18n/ru.ts` defines `TranslationType`; `en.ts` must mirror
  its shape — enforced by a unit test in CI)

## Getting started

```powershell
cd src/frontend
npm ci
npm run dev   # http://localhost:3000
```

For the standard local workflow (matching CI ports):

```powershell
cd src/frontend
.\node_modules\.bin\vite.cmd --port 3100 --host 127.0.0.1
```

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Editor (no 2FA) | `e.smirnova@projectflow.dev` | `demo1234` |
| Admin (TOTP required) | `a.morozov@projectflow.dev` | `ProjectFlow!2026` |

Demo data is seeded from `src/frontend/src/state/mock-data.ts`.

## Commands

All commands run from `src/frontend`:

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server |
| `.\node_modules\.bin\tsc.cmd --noEmit` | Type check (used as "lint") |
| `.\node_modules\.bin\vite.cmd build` | Production build |
| `npm test` | Unit tests (Vitest + happy-dom) |
| `npm run test:e2e` | Playwright smoke suite (Chromium; reuses a running dev server on :3100 locally) |
| `npm run docs:components` | Regenerate the component reference (`docs/`) — commit together with code changes |

## CI

`.github/workflows/ci.yml` runs four sequential gates on pushes to `master` and on pull
requests:

1. **Typecheck & Build** — `tsc --noEmit` + `vite build`
2. **Docs drift gate** — regenerates the component reference and fails if `docs/` changed
3. **Unit tests** — the Vitest suite, including the ru/en structural i18n sync test
4. **E2E smoke (Playwright)** — Chromium smoke specs (`src/frontend/e2e/`): entity-lookup
   modal focus trap / Escape, sidebar navigation, and a reminder CRUD cycle; every step
   asserts a clean browser console; one retry in CI

## Project structure

```
BusinessUI/
├── .github/workflows/ci.yml   # CI gates
├── docs/                      # layout canons + generated component reference
├── AGENTS.md                  # contributor rules (hard constraints, conventions)
└── src/frontend/
    ├── scripts/components-reference/   # docs generator (scan + generate)
    ├── vitest.config.ts
    └── src/
        ├── app-root.ts        # shell: sidebar, view loaders, render switch
        ├── state/store.ts     # single monolithic store
        ├── mock-data.ts       # demo seed data
        ├── domain/            # navigation (VIEW_SEGMENTS), RBAC (canViewNavTarget)
        ├── i18n/              # ru.ts (source of truth), en.ts, i18n-sync.test.ts
        ├── types/             # shared types incl. ActiveView
        └── components/
            ├── common/        # shared widgets, modals, portal
            ├── views/         # page components (app-<name>/)
            ├── layout/
            └── dashboard/
```

## Documentation

- **Storybook** — in-app at `#/storybook`: live stories for every component with interactive
  controls and code samples.
- **Component reference** — `docs/WebComponentsReference.md` and `docs/components.json`,
  generated from `@property`/event/slot metadata plus story docs (`npm run docs:components`).
- **Layout canons** — `docs/CardViewsCanon.md` and `docs/ListViewsCanon.md` define the visual
  standards for card and list views; the BusinessUI components themselves are the reference
  implementations.

## Conventions

- **LF line endings** for all files.
- The design is the source of truth: components must not be restyled or substituted
  (e.g. native `<button>` elements stay native — `app-button` renders square).
- Finance/planning UI must not be reintroduced.
- After every batch of edits: `tsc --noEmit`, `vite build`, and a browser smoke test of the
  affected views with an error-free console.

## Known leftovers

Pending decision (present in code, not yet removed):

- the base `app-gantt` component and the «Gantt» tab in project detail (a plain task timeline
  over `projectTasks`, without any planning data);
- scattered unused i18n strings about the removed domains (time/expense fields, calculations,
  invoices); ru/en files have inconsistent indentation in places.
