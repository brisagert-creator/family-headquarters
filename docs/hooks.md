# Kiro agent hooks

Hook definitions live in `.kiro/hooks/*.json`. Each command hook runs a script in `scripts/` so the same check can also be run by hand or in CI.

| Hook | Trigger | Runs | Blocks? |
|---|---|---|---|
| `quality-check-after-task` | PostTaskExec (spec task completed) | `npm run check`: tsc, ESLint, Vitest unit + fast-check properties, PoC checksum guard | no, reports |
| `cast-manager-tests` | PostFileSave `cast-manager/**/*.py` | `npm run test:cast`: pytest + Hypothesis; lists skipped hardware tests | no, reports |
| `api-contract-check` | PostFileSave on shared protocol, server cast/http, MCP tools, Cast Manager models/api/service | `npm run test:contract`: cross-language contract test + WebSocket message properties + HTTP/MCP tests | no, reports |
| `db-migration-check` | PostFileSave `packages/server/src/db/**` | `npm run test:db`: idempotency, rollback on failure, constraints | no, reports |
| `privacy-scan-on-config` | PostFileSave config/docs (`.env*`, `.json`, `.yml`, `.toml`, `.md`, `config.ts/py`) | `npm run scan:privacy` | no, reports |
| `gate-push-privacy` | PreToolUse on shell tools | if the command contains `git push`: privacy scan with history | **yes** (exit 2) |
| `protect-hardware-poc` | PreToolUse on file and shell tools | blocks writes/moves/deletes in `hardware-poc/` | **yes** (exit 2) |
| `docs-sync` | PostFileSave on ports/env/scripts/build/CI/MCP/entry points | agent prompt: update stale install docs, list inconsistencies, never publish | n/a (agent) |

## The checks behind the hooks
- **Privacy scan** (`scripts/privacy-scan.mjs`): private keys, GitHub/AWS/Google/Slack/API tokens, published `.env` files, real values from the local `.env` (such as the Cast app ID) anywhere in publishable files, private IPv4 and MAC addresses outside test files, non-placeholder emails (warning), and terms from an optional git-ignored `scripts/privacy-denylist.txt` (family names, Wi-Fi names, ...). `--history` also scans every commit's added lines. Findings never print the matched value. Runs `gitleaks` too when it is installed (it is not on the dev machine). Verified by planting a fake IP, MAC, GitHub token, email, and the real app ID in a temporary file: every rule fired, and the file was deleted.
- **Contract test** (`scripts/contract.test.ts` + `cast-manager/tests/contract_dump.py`): records real Cast Manager replies (simulated adapter), replays them over HTTP, and runs the server's `CastManagerClient` and all nine MCP tools against them; also publishes a real server snapshot through the Cast Manager's `/bridge`. Skips with a visible marker if the Python venv is missing.
- **PoC guard**: `protect-poc.mjs` (agent, before the edit) plus `poc-guard.mjs` checksums (anyone, in `npm run check`).

## Design choices
- **No loops.** Hooks that run tests never write files. `docs-sync` edits Markdown, which only triggers the read-only privacy scan.
- **Cheap triggers.** PostFileSave matchers are narrow, so a save runs only the relevant suite (1-4 s), not everything. The full `npm run check` runs once per completed spec task.
- **No Stop hook.** Kiro documents forwarding command output for SessionStart, UserPromptSubmit, and PreToolUse; for Stop it does not, so a failing check there would be silent. The PostTaskExec quality hook covers "after implementation".
- **PreToolUse input is searched, not parsed by field.** Observed shape: `session_id, hook_event_name, cwd, tool_name, tool_input` (PreToolUse) and `... file_path` (PostFileSave). The scripts still search all string values so they keep working if fields are renamed; `protect-poc` treats file-tool paths and shell commands differently so docs that merely mention the folder are not blocked.
- **stdin is read with a time limit.** Kiro does not close stdin for PostTaskExec hooks; a blocking read hung the quality hook (found when it fired for real). Scripts stop reading after a short idle period.
- **Known false trigger:** `gate-push` scans whenever "git push" appears in a shell command's text, even inside a string. It costs about a second and never blocks a clean repo.
- **docs-sync can re-trigger itself** when its fix touches a watched file (it fired again after the agent updated `.env.example` in response to it). Bounded in practice: the agent only edits Markdown in response, and Markdown is not watched. The first matcher also matched any `config.ts` (including a chime schema module) and was narrowed.

## Evidence of hooks firing
Every hook script appends a line to `data/hook-log.jsonl` (git-ignored): time, hook, decision or pass/fail, tool name, input key names, skipped tests. No input values. Entries from manual dry runs were deleted, so the log only contains real triggers. Summaries are copied into `docs/kiro-development.md` when they happen.
