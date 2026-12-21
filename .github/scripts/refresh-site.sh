#!/usr/bin/env bash
# Rebuild the site from the database just uploaded, then keep this schedule alive.
# Needs VERCEL_DEPLOY_HOOK, GITHUB_REPOSITORY and an authenticated gh with actions: write.
set -euo pipefail

: "${VERCEL_DEPLOY_HOOK:?The VERCEL_DEPLOY_HOOK secret is not set, so the site was not rebuilt}"

# The hook's address is the secret: keeps a refusal from passing as success, and the
# response body is dropped because it is of no use here.
curl --fail --silent --show-error --max-time 60 --request POST "$VERCEL_DEPLOY_HOOK" > /dev/null
echo "Site build requested"

# GitHub pauses a schedule after 60 days without repository activity. The daily run no longer
# commits, so enabling the workflow again on every run is what keeps the schedule going.
gh api --method PUT "repos/${GITHUB_REPOSITORY}/actions/workflows/daily_pipeline.yml/enable"
echo "Workflow enabled"
