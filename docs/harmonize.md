# Harmonize

`qol-mini harmonize` makes one repo work under both agents. The first run
picks the source of truth, the side the repo already holds most of; every
run converts that side to the other one. A repo that already holds both keeps
what the other side has on its own: it is never converted back. Targets:
Claude Code 2.1.277 and later, OpenCode 2.1 and later.

| Command | Does |
|---|---|
| `qol-mini harmonize <project>` | plan the repo, show every move, write it |
| `qol-mini harmonize <project> --dry-run` | show the plan, write nothing |
| `qol-mini harmonize <project> --only <slices>` | `rules`, `perm`, `mcp`, `commands`, `agents`, `skills`, `lsp`, comma-separated |
| `qol-mini harmonize --only lsp` | [Project and user LSP inventory](lsp.md), included by default in run and check; add `--probe` for live diagnostics |
| `qol-mini harmonize check <project>` | exit 0 in sync, 1 pending update, 2 conflict or generated file edited or missing |
| `qol-mini harmonize undo <project>` | put the repo back, from the lock and the backups; `--dry-run` lists the steps |
| `qol-mini harmonize scan <roots...>` | list repos to harmonize under each root, write nothing |

Common options: `--from claude\|opencode\|auto` (detected on the first run,
kept on the next, `auto` detects again), `--rules pure\|bridge\|symlink`
(kept on the next run), `--replace`, `--json`, `-y`. An unknown value is an
error. A project argument works like the skills commands: absent, the git
root above the current directory.

## What reaches a teammate

`harmonize check` lists Git warnings for root rules, shared Claude Code and
OpenCode configuration, `.mcp.json`, the lock, recorded artifacts and their
sources, and skill pairs recorded as `share`. An ignored, untracked or
uncommitted file can leave another checkout with different behavior. The
check also flags home directory paths in shared config and rules up to
2 MiB and absolute, broken or external links at those paths.

The JSON `warnings` array is advisory. Review secrets before adding files.
The check never stages files, changes ignore rules or prints file contents.
Local settings are outside this Git check. Git status cannot establish that
a commit has been pushed or that the other machine has the same tools.

## Shared skills

`qol-mini harmonize .` includes skills. `--only skills` limits the run to them.
At the project root, each standard `<name>/SKILL.md` under `.agents/skills` or
`.claude/skills` gets one directory in `.agents/skills` and one relative link
in `.claude/skills`. The plan covers unmanaged skills without adding them to
the managed set. Commit both paths and the lock.

The comparison includes supporting files, raw bytes, permissions and empty
directories. Differences block the entire plan, even under `--replace`.
`check` reports missing links and conflicts. `undo` restores the original
layout and refuses to recreate a duplicate from changed content.

Skills with secret answers or ignored local files stay private. Nested roots
stay scoped. Review client-specific skills in `.opencode/skill(s)`, `.vibe/skills`
and `.gemini/skills` before moving them. Unknown links require manual review.
See [ADR 0013](adr/0013-shared-project-skills.md).

## What converts

What OpenCode reads is checked against `@opencode/schema` 2.1, the schemas
OpenCode loads its config with: the test suite decodes every generated file.

| Slice | Claude Code | OpenCode 2.1 | Notes |
|---|---|---|---|
| Rules | `CLAUDE.md` | `AGENTS.md` | AGENTS.md becomes the canonical file, the only one after a `pure` run |
| Permissions | `permissions.allow/ask/deny` in settings.json | native `permissions` array in opencode.json | see below |
| Commands | `.claude/commands/*.md` | `.opencode/commands/*.md` (the dir the repo already uses) | `description`, `model`, `context: fork` + `agent` <-> `subagent` + `agent`; body untouched |
| Agents | `.claude/agents/*.md` | `.opencode/agents/*.md` | native keys only: `description`, `mode: subagent`, `model`, `steps` <-> `maxTurns`, `color` as hex, `permissions` |
| MCP | `.mcp.json` `mcpServers` | `mcp.servers` in opencode.json | stdio <-> `local` command array, `http`/`sse` <-> `remote`; `${VAR}` <-> `{env:VAR}` |
| Models | `opus`, `sonnet`, `haiku`, `fable`, `claude-*` | `anthropic/claude-*` | the alias follows its family's latest model; `inherit` is omitted |
| Skills | `.claude/skills/<name>` | `.agents/skills/<name>` | one relative directory symlink per shared skill |
| Hooks | `hooks` in settings.json | plugin events and hooks | reported with the event or hook a plugin listens to; not converted |

Before sharing skills, `harmonize` checks literal `.claude/skills` paths in
root build and lint configs and direct files in `.github/workflows`, `.claude/hooks`,
`.husky`, `.vite-hooks`, `scripts` and `gates`. A conflict names the file and line.
Target `.agents/skills` in staged globs and lint commands. Exclude only managed
skills from formatters. Run the lint command with a deliberate error in a local
skill, then remove the error and check that managed files remain unchanged.
The scan skips symlinks and does not resolve variables or nested scripts.
Files over 2 MiB stop the scan. The kit leaves tooling files untouched.

A key, rule or server with no counterpart is named in the output, never
dropped silently: `allowed-tools` (a per-turn grant OpenCode has no form
for), `argument-hint`, `permissionMode`, an unmapped model, `${VAR:-default}`
(OpenCode has no default), a disabled OpenCode server (not converted).

### Permissions

| Claude Code | OpenCode | |
|---|---|---|
| `Bash(git:*)`, `Bash(git *)` | `shell` `git *` | |
| `Read(./p)`, `Edit(/p)`, `Write(//abs)` | `read`/`edit` `p`, `p`, `/abs` | OpenCode matches paths from the project root |
| `WebFetch(domain:d)` | `webfetch` `https://d/*` and `http://d/*` | a `*` in the domain matches more URLs in OpenCode: named |
| `Agent(x)`, `Skill(x)` | `subagent` `x`, `skill` `x` | |
| `mcp__server__tool` | `server_tool` | |

- Precedence. Claude Code applies deny, then ask, then allow. OpenCode
  applies the last matching rule. Converted rules are written allow, then
  ask, then deny, ahead of the user's own `permissions` entries, which keep
  the last word.
- OpenCode evaluates a legacy `permission` map before the `permissions`
  array. A converted rule that would override a stricter legacy rule is a
  conflict: nothing is written until `--replace`.
- An agent's `tools` list is an allowlist: it becomes `deny *`, one allow per
  tool, then the project's ask and deny rules again. OpenCode evaluates an
  agent's rules after the project's; Claude Code applies the project's denies
  to subagents too.
- OpenCode -> Claude Code: an exception, a looser rule after a stricter one
  it overlaps, has no Claude Code form: it is named, and Claude Code keeps
  the stricter rule.

### Files the user wrote

`opencode.json`, `opencode.jsonc`, `settings.json` and `.mcp.json` are
patched in place: only the keys the kit owns move, comments, key order and
indent stay. The run backs up what it changes in
`.claude/.qol-mini-cache/harmony/`, ignored by Git. A file changed since
the last run needs `--replace`. `settings.local.json` is machine-local and is
never converted.

## Rules modes

| Mode | Result | For |
|---|---|---|
| `pure` (default) | `AGENTS.md` alone | Claude Code v2.1.277 and later reads it natively |
| `bridge` | + `CLAUDE.md` holding `@AGENTS.md` | sessions that cannot read AGENTS.md: pre-2.1.277 versions, a disabled plugin, a `CLAUDE.local.md` in the tree |
| `symlink` | + `CLAUDE.md -> AGENTS.md` | the layout a repo held before, on platforms that allow symlinks |

A run warns when a `CLAUDE.md`, a `.claude/CLAUDE.md` or a `CLAUDE.local.md`
sits in or above the repo: those files make Claude Code skip `AGENTS.md`, and
the bridge mode is the answer.

Two rules files where one imports the other (`Follow @CLAUDE.md` in
AGENTS.md, or `@AGENTS.md` plus other lines in CLAUDE.md) are one set of
rules: AGENTS.md becomes the importing file with the imported one in place
of the import line, and the replaced line is named. OpenCode does not expand
imports, so before the merge it read the importing file alone. Two rules
files that differ otherwise are a conflict: nothing is written until
`--replace` says which side wins, `--from claude` keeps `CLAUDE.md`, `--from
opencode` keeps `AGENTS.md`.

## References and rule length

`--adapt plan.json` takes an ordered array of exact replacements, for example
`[{"path":"AGENTS.md","find":"\nDetails\n","replace":"\n## Details\n"}]`.
Each match must be unique after reference repair and before `--extract`.
Allowed targets: `AGENTS.md`, `README.md`, and unmanaged
`.agents/skills/<name>/SKILL.md` or `.claude/skills/<name>/SKILL.md`. To create a missing handoff only, include
`{"path":"TODO.md","find":null,"replace":"# TODO\n"}`. An existing handoff
stops the plan before any writes. Preview with `--dry-run`; `undo` restores
the original bytes. Omit the one-time plan on later runs.

Migration to `pure` updates references to the root `CLAUDE.md` in the rules
and in Git-tracked Markdown and full-line comments. For a repo already in
`pure` mode, start the pass with `--references`. Preview the affected paths:

```sh
qol-mini harmonize run . --references --dry-run
qol-mini harmonize . --extract 2-4,7 --reflow --dry-run
```

The pass treats bare names as root references in prose, resolves `./` and
`../` relative to the document, and skips fenced commands, URLs, hidden
paths, nested `CLAUDE.md` scopes, symlinks, binary files and files over
4 MiB. Without Git, discovery covers root Markdown files. A bare name in a
directory listing inside a code fence counts as a reference. Review the
plan in repositories that document the filename itself.

`--extract` counts `##` headings from 1, outside fenced code. Pick the
reference sections, keeping instructions needed every session in `AGENTS.md`.
The original headings stay with links to `AGENTS.reference.md`. An existing
destination or an invalid range stops the run before writes. `--reflow`
splits top-level `- ` bullets longer than 400 characters at sentence breaks.
Both options include the reference pass. `vitals --fix` never selects sections
or rewrites instructions based on a length warning.

`check` reports new stale references as `update` after a recorded migration
or repair. `undo` checks the edited files and their backups before replaying
any moves. Later edits block this replay unless `--replace` is explicit.

## Switching agents

`check` runs the conversion plan without writing. Without a `harmonize` section
in the lock, an empty plan with no conflicts passes. Pending conversions and
conflicts still appear in the report. New permissions, agents and
commands can require updates even when every locked file matches. Invalid YAML
in a selected source blocks the run. The conflict names the file and line.

The `gsd-file-manifest.json` files in `.claude/` and `.opencode/` reserve
agent and command names on both sides, including under `--replace`. If versions
differ, use the GSD installer from the project root, choose local scope and
the same release for Claude Code and OpenCode, then run `harmonize check`.
The kit never runs the installer. Missing manifests limit ownership detection.

## The lock

`.claude/qol-mini.lock.json` gains a `harmonize` section: the direction, the
rules mode, every generated file with the hash of its bytes and of its
sources. `check` reports `ok`, `update` (a source changed, exit 1), `drift`
(a generated file edited or missing, exit 2) per file, rules by layout state.
`undo` replays the moves of every run backwards, restores replaced files
from their first backup, removes created files, and drops the section,
keeping `skills`. A generated file edited since the run is left in place and
named, with the section and its backups, until `undo --replace`.
Commit the lock: `check` and `undo` read it on every machine.

Every run but a conflict ends naming the kept files git ignores: AGENTS.md,
CLAUDE.md under `bridge` or `symlink`, the lock and each generated file,
with the `.gitignore` line that ignores it (`git check-ignore -v`). Nothing
is blocked: removing that line is the user's call.

A repo that runs its own installer-managed trees (`.opencode/` fully managed
by another tool) still harmonizes: generated files the run does not own are
never overwritten without `--replace`, and a name it would overwrite is named
as a warning.
