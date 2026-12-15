# 0012 — Third-party skills are versioned dependencies

## Context

The npm package ships the kit's own skill templates. Third-party authors
publish on independent schedules. A branch is mutable; a project must keep
the same instructions until its maintainers choose to update them.

## Decision

- Keep one native bank. Publish a separate reviewed `catalog.json` on the
  kit's default branch. Bundle a bootstrap copy. Only `skills catalog sync`
  refreshes the cached approvals. A project lock is never a download source.
- Record repository, directory, full commit, license, individual SHA-256
  digests and the normalized tree hash. Admit Markdown and plain text only,
  including the license. Never run upstream setup or render placeholders.
- A daily job proposes path-specific commits at least 72 hours old. Changes
  to the license or unsupported file types require manual review. A pull
  request is a proposal, not an approval. Only merging publishes a revision.
- Install only on request. Replace a clean external tree as a unit. Refuse
  local edits without `--replace`; never mix third-party revisions. Native
  templates keep their three-way merge. Frozen checks work offline.

## Consequences

Catalog changes do not require npm releases. GitHub and the maintainers
of the kit's default branch are trust roots. Hashes detect altered downloads,
not malicious approved instructions. Review the upstream diff before merging.
Explicit project paths bound fleet operations. No daemon updates working trees.
