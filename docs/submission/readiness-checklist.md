# Public repository readiness checklist

The repository is already public on GitHub (created that way). This list covers what should be true before the submission links to it.

## Decisions for the owner
- [ ] **License.** `LICENSE` is the GitHub-generated AGPL-3.0 text from repository creation. Keep it, or choose another (e.g. MIT, Apache-2.0). README says "pending".
- [ ] Commit `.kiro/settings/mcp.json`? It contains no secrets and makes the `.kiro` directory complete. (The agent cannot write that folder.)
- [ ] Publish the Cast receiver, or keep it as a development receiver (only registered devices can launch it).

## Privacy and security
- [x] `npm run scan:privacy:history`: no credentials, private IPs, MACs, real `.env` values, or published `.env` files in files or history (2026-12-03).
- [ ] Fill `scripts/privacy-denylist.txt` (git-ignored) with real family names, street, and Wi-Fi names, then re-run the history scan.
- [ ] Optional: install `gitleaks`; the scan uses it automatically.
- [x] Demo data is fictional (Morgan, Alex, Sam; "The Demo Household").
- [x] Cast app ID only in the git-ignored `.env`.
- [ ] Screenshots and video: only fictional names on screen.

## Quality
- [x] `npm run check` green (151 tests), `npm run test:cast` green (30 tests, 2 hardware skipped), `npm run build` green.
- [ ] Browser end-to-end tests and viewport checks (not built).
- [ ] Owner walkthrough of the new screens: PIN creation, onboarding, Family, keep-on (built while the owner was away).
- [ ] Hardware re-check after the latest changes (receiver v6; keep-on on the real Hub).
- [ ] `npm audit` (0 vulnerabilities at last install) and `pip` dependency review.

## Documentation
- [x] README, install, architecture, troubleshooting, Cast limitations, security, testing, MCP, hooks.
- [x] Development record with real events only.
- [ ] Screenshots in the README.
- [ ] Repository link in the Devpost and blog drafts.
