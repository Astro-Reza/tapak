# AGENTS.md

TAPAK (repo `marswalk`): Mars EVA route planner. Vite, React 19, TypeScript 7 strict, Tailwind v4. `backend/` is Flask, `api/` holds Vercel functions.

## Commands

- `npm run lint` boundaries and timer rules, `npm run typecheck`, `npm test`, `npm run build`
- `cd backend && python -m pytest`
- All of these run in CI and must pass before a PR is ready.

## Layout

- `src/engine/` is the framework-free science engine. It imports only `node:` builtins and itself. Everything else reaches it through `src/engine/index.js` (`@/engine`). Lint enforces both directions.
- `src/screens/`, `src/features/<name>/` (one folder per feature: screen, logic and tests together), `src/components/`, `src/sim/`, `src/tour/`, `src/lib/`, `src/data/` are the UI.
- Tests are `*.test.mjs|js|ts` files anywhere under `src`, `api` or `test`; they are discovered automatically.

## Skills

Tool-neutral skills go in `agents/skills/<name>/SKILL.md`; `npm run sync:agents` copies them to `.claude/skills/` and CI fails if the copy is stale. Review a PR with `agents/skills/review-pr/SKILL.md`. `CLAUDE.md` and `GEMINI.md` are one-line pointers to this file and must stay that way (`npm run check:agents`).

## Rules that lint cannot enforce

- Fix the root cause. Do not add timers, sleeps, retries or polling to hide a race or a slow path. `setTimeout` and `setInterval` are lint errors; do not extend `tools/lint/timer-allowlist.json` to get past that.
- Write no comments in code.
- Create no markdown files unless the task asks for one.
- Commit messages are one terse line with no narration.
- Every PR description fills in Goal, Root cause, Change and Verification.

## Corrections

When you are corrected, encode the correction as a lint rule in `tools/lint/rules/` with a test in `test/`, or as a type or structural change. Add a line here only if no mechanical option exists.
