#!/usr/bin/env bash
# What a push to main still has to do for a release, as outputs of a workflow step:
#   released=true  the version is out already
#   tested=RUN     that run on a claude/ branch tested exactly this code, and its signed APK can be published
# scripts/plan-release.sh TAG
set -euo pipefail
repo=repos/$GITHUB_REPOSITORY

if [ -n "$(gh api "$repo/git/matching-refs/tags/$1" --jq ".[] | select(.ref == \"refs/tags/$1\") | .ref")" ]; then
    echo "$1 is released already" >&2
    echo "released=true"
    exit
fi

# The same files give the same tree, whatever the commit. A test from before the latest release updated from an older one.
tree=$(git rev-parse "HEAD^{tree}")
latest=$(gh api "$repo/releases/latest" --jq .published_at)
workflow=${GITHUB_WORKFLOW_REF%%@*}
runs=$(gh api "$repo/actions/workflows/${workflow##*/}/runs?event=push&status=success&per_page=20" --jq \
    ".workflow_runs[] | select((.head_branch | startswith(\"claude/\")) and .created_at > \"$latest\") | \"\(.id) \(.head_commit.tree_id)\"")
while read -r run tested; do
    [ "$tested" = "$tree" ] || continue
    if [ -n "$(gh api "$repo/actions/runs/$run/artifacts" --jq '.artifacts[] | select(.name == "signed-release" and (.expired | not)) | .id')" ]; then
        echo "Run $run tested this code" >&2
        echo "tested=$run"
        break
    fi
done <<< "$runs"
