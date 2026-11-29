#!/usr/bin/env bash
# Local secret scan. CI runs gitleaks separately on the full history.
# Gitignored files (such as .env.local) are intentionally out of scope: they never reach git.
set -euo pipefail

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks is not installed. Install it with: brew install gitleaks" >&2
  exit 1
fi

# 1. No credential-shaped file may be tracked.
tracked_bad="$(git ls-files | grep -E '(^|/)(\.env($|\.)|.*-firebase-adminsdk-.*\.json$|serviceAccount.*\.json$|.*\.pem$|.*\.key$)' | grep -v -E '(^|/)\.env\.example$' || true)"
if [ -n "$tracked_bad" ]; then
  echo "Credential-shaped files are tracked by git:" >&2
  echo "$tracked_bad" >&2
  exit 1
fi

# 2. Scan commit history and anything staged. Findings are redacted.
gitleaks git --redact --no-banner .
gitleaks git --pre-commit --staged --redact --no-banner .
echo "secrets:scan OK"
