# satung-satang

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `PPIONGG/satung-satang` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Checks

Run `pnpm check` before a commit: typecheck, lint, tests and the condition check, one line per step, stopping at the first that fails. Add `--e2e` when the change touches a screen.

## Database

Create every migration with `pnpm --filter api db:new-migration <name>`. It runs against a scratch database and drops it, so `satung` and `satung_test` stay untouched. See "สร้าง migration" in `README.md`.

## Production

A push to `main` deploys itself once CI passes. A commit that adds a migration stops there and needs `pnpm deploy:vps`, run only when the owner says so. To read or add data on the live site, use `pnpm prod:sql` and `pnpm prod:entries`. `pnpm deploy:vps --check` prints the commit the live site runs, once `main` is pushed and its CI is green. See `docs/deploy.md`.
