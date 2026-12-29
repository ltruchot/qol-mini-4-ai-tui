# 0016 — Project-local runtime

## Context

Agent hooks can load across projects. A project may require pnpm via `devEngines`
or defer new downloads with `minimumReleaseAge`. Compaction must work offline.

## Decision

Install with npm or pnpm in one checkout. Merge Claude Code hooks into
`.claude/settings.local.json`. Store local scripts, sounds and one-shot tokens
under `.claude/qol-mini/`. OpenCode loads `.opencode/plugins/qol-mini/`;
the plugin reads the same local settings. The workspace editor setting is opt-in.
No installation writes user configuration. Caches and backups stay in the checkout.

After review, `npm --prefix .claude/qol-mini run release` runs the private
package script with the original session directory in `INIT_CWD`. No package
resolution is needed. The standalone CLI also accepts `kaizen release [directory]`.
This supersedes the release command in ADR 0011 and user cache paths in ADR 0013.

## Consequences

Install once per checkout. A shared skill alone does not install a runtime.
Keep any previous undo backups until the changes they protect are settled.
OpenCode native sound and terminal title preferences remain optional and
user-controlled. A project plugin cannot remove the built-in `/compact` entry.
