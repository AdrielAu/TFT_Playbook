# AGENTS.md

Instructions for every coding agent in this repo (Claude Code, Codex, Antigravity, and others).

## Before you start

- **Any code change** (writing, editing, refactoring or reviewing code): read `docs/agents/coding-standards.md` first and follow it.
- **Any frontend, UI or visual design work**: read `docs/agents/frontend-workflow.md` first and follow its steps in order.
- **Any video, motion graphic, captions or overlay**: load the `hyperframes` skill and read it before doing anything else.

## Design truth

- `DESIGN.md` (visual system) and `PRODUCT.md` (audience, purpose, voice) at the repo root are the only design sources of truth.
- Never create another theme, palette, token or design-spec file (`design-system/`, `MASTER.md`, `theme.md`, `brand.md` and the like). If a skill wants to write one, put that content into `DESIGN.md` instead.
- In code, design tokens live in exactly one file, which `DESIGN.md` names.

## Skills

- Skills live once, in `.agents/skills/`, and are committed. `.claude/skills` is a local link to that folder. If it is missing, run `scripts/link-skills.ps1` (Windows) or `scripts/link-skills.sh`.
- Install new skills with `npx skills add <source> -a codex -y` so they land in `.agents/skills/` only.
- Update every skill with `scripts/update-skills.ps1` or `scripts/update-skills.sh`.
- Only use the `unslop` skill when the user explicitly asks for it.
- Only use the `raw-dog` skill when the user explicitly says they want to raw dog it or are raw dogging it.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `AdrielAu/TFT_Playbook`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Project

TypeScript, Vite, React and Vitest (ADR 0001). Pages deploy to `/TFT_Playbook/` on GitHub Pages.

- Install: `npm ci`
- Run the public site locally: `npm run dev`
- Test (schema, core, and validation of the committed files in `data/`): `npm test`
- Build (type-checks, then bundles from committed files only, fetching nothing): `npm run build`
- Preview the build: `npm run preview`
- Editor (local only, never built into the site): `npm run editor`, then open http://localhost:5174/ (port from `EDITOR_PORT`). It writes `data/sets/<n>/playbook.json` through the schema and serializer.

Layout: `src/core/` is the schema and the pure playbook core (no I/O, no React), `src/site/` is the public site, `src/editor/` and `editor/` are the local editor (server in `editor/server.mjs`), `data/` holds `setting.json`, `aliases.json` and one folder per set (`sets/<n>/playbook.json`, `snapshot.json`). Write data files only through `src/core/serialize.ts` so diffs stay stable.
