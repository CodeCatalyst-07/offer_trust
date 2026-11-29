# Manual Steps Required from the User

This file lists actions that require user credentials, console access, manual testing, or explicit push/deploy approval.

## Phase 2.1b (Completed)

1. Review the Phase 2.1b changes and `docs/reports/PHASE-2.1b-REPORT.md`.
2. Push `main` to `origin` and confirm a green GitHub Actions CI run.
3. Decide whether to commit `.kiro/specs` (never commit `.kiro/settings` or any `.env` / key files).

## Phase 2.2

1. Run `npm run llm:smoke` with a valid API key (`JARVISLABS_API_KEY` or `GEMINI_API_KEY`) to test live extraction accuracy and explanation formatting on 10 fixture letters.
2. Review the Phase 2.2 changes and `docs/reports/PHASE-2.2-REPORT.md`.
