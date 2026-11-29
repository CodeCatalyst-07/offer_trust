#!/usr/bin/env bash
# Local secret scan. CI runs gitleaks separately.
set -euo pipefail

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks is not installed. Install it with: brew install gitleaks" >&2
  exit 1
fi

# Scan the working tree (including uncommitted files) and git history. Findings are redacted.
gitleaks detect --source . --redact --no-banner --verbose
gitleaks detect --source . --no-git --redact --no-banner
echo "secrets:scan OK"
