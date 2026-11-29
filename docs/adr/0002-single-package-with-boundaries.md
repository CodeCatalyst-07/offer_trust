# 0002. Single package with enforced boundaries

Status: Accepted

## Context

The code has pure domain logic, server code, a browser app and a model layer. They must not tangle: a browser bundle must never contain server code, and domain logic must be testable without a framework. Workspaces would add tooling cost for a small team and a short project.

## Decision

One npm package with a fixed layout and import rules (`docs/ARCHITECTURE.md`): `shared <- core <- (llm, server)` and `web -> shared`. ESLint enforces them (`eslint-plugin-boundaries` and `no-restricted-imports`), so a violation fails `npm run lint` and CI. A test lints sample snippets with the same rules to prove they fire. `tests/` is outside the rules and may import anything.

TypeScript is strict. Two tsconfigs keep types honest: the server and scripts have no DOM types, the web app has no Node types. Relative imports use `.js` extensions (NodeNext style) so the code also runs as Node ES modules on Vercel.

## Consequences

- One install, one lockfile, one CI job.
- Boundaries rely on lint, not on package manifests, so a determined contributor could disable a rule. Code review and the boundary test guard against that.
- If the project grows, the same folders can become workspaces without changing imports.
