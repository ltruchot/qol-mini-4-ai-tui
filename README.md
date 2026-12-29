# qol-mini-4-ai-tui

[![test](https://github.com/ltruchot/qol-mini-4-ai-tui/actions/workflows/test.yml/badge.svg)](https://github.com/ltruchot/qol-mini-4-ai-tui/actions/workflows/test.yml)

Kit for [Claude Code](https://code.claude.com) and
[OpenCode](https://opencode.ai): hooks and a status line for the selected project,
skills per project, one repo harmonized for both agents, one repo audited for
both agents. One install wires both agents. One package, `qol-mini`.

For several sessions at once: each one shows whether it is running, waiting on
you, or idle.

| | |
|---|---|
| **Context gauge** | `Opus 5 (1M context) high ▓▓▓▓░░░░░░ 88/200k · my-project` — green, orange at 100k, red at 200k; the config dir appended when `CLAUDE_CONFIG_DIR` is not `~/.claude` |
| **Sounds** | two rising notes: input needed · one low note: turn over · Orca handles its own notifications |
| **Tab marker** (VS Code, Cursor, opt-in) | `🟢 my-project` working · `🔴 my-project` blocked on you · `🟡 my-project` idle |
| **Kaizen** | manual `/compact` waits for a review in projects with the `kaizen` skill |
| **Skills, per project** | `qol-mini skills install qa-pr ./my-project` — placeholders filled, local edits merged on update |
| **Harmonize, per repo** | `qol-mini harmonize /path/to/repo` — one repo, both agents: rules, permissions, commands, agents, MCP |
| **Vitals, per repo** | `qol-mini vitals /path/to/repo` — read-only audit of the rules file and the skills, as each agent loads them; exit 1 when a probe fails |
| **Opt out, per project** | `touch <project>/.claude/qol-mini-off` — [what it silences](#leave-one-project-alone) |

| Supported | |
|---|---|
| Node.js | `>=22.18` |
| Claude Code | `>=2.1.277`, which reads `AGENTS.md` |
| OpenCode | `>=2.1`, published as `@opencode/*` on npm; the `opencode-ai` package is 1.x |
| OS | Linux, macOS, WSL, Windows |
| Editor (tab marker) | VS Code, Cursor |
| License | MIT |

## Quick start

### Once per checkout

```bash
pnpm dlx qol-mini install
pnpm dlx qol-mini skills install kaizen .
```

### Optional project tools, from the repo root

```bash
pnpm dlx qol-mini vitals .
pnpm dlx qol-mini harmonize . --dry-run
pnpm dlx qol-mini harmonize .
pnpm dlx qol-mini skills install kaizen agents-md-review skills-review .
pnpm dlx qol-mini skills install .
pnpm dlx qol-mini skills update .
pnpm dlx qol-mini vitals . --fix --dry-run
pnpm dlx qol-mini vitals . --fix
```

### Review in a new agent session

```text
/agents-md-review
```

```text
/skills-review
```

### Verify locally and in CI

```bash
pnpm dlx qol-mini harmonize check .
pnpm dlx qol-mini skills check --frozen .
pnpm dlx qol-mini vitals . --repo-only
```

## Install

```sh
npx --yes qol-mini@latest install --project /path/to/project
npx --yes qol-mini@latest skills install kaizen /path/to/project
```

| Scope | Behavior |
|---|---|
| Project | `install`, `uninstall`, `vscode`: Git root or current directory; `--project <dir>` selects an existing directory |
| Package manager restrictions | run the two npm commands above from a separate directory; keep the project policies intact |
| Migration | remove the kit's user hooks and plugin separately to avoid duplicate events; project setup leaves user files untouched |

| Command | From a clone, with [Vite+](https://viteplus.dev) (`.sh`, `.ps1`) |
|---|---|
| `qol-mini install` | `./install.sh` |
| `qol-mini uninstall` | `./uninstall.sh` |
| `qol-mini vscode` | `./install-vscode.sh` |
| `qol-mini skills install` | `./install-skills.sh` |
| `qol-mini skills <other>` | `./scripts/qol-mini.sh skills <other>` |
| `qol-mini --version`, `-v` | |

| `qol-mini install` asks | When |
|---|---|
| four yes/no questions: gauge, sounds, project Kaizen gate, tab marker | no option and a real console |
| install the local `/kaizen` skill and OpenCode command (default yes) | interactive install in a Git checkout with the gate enabled |
| two numbers: the orange and the red threshold | the gauge answered yes |
| nothing | any option, or a stdin that is not a console |

| Target | Project files |
|---|---|
| Claude Code | `.claude/settings.local.json` merged and backed up; `.claude/qol-mini/` for the runtime |
| OpenCode | `.opencode/plugins/qol-mini/`; `cli.json` stays untouched |
| Optional OpenCode terminal preferences | `attention.sound: false` to avoid duplicate audio; `terminal.title: false` for tab markers. [Terminal settings](https://opencode.ai/docs/cli/config) have no project file |

### Options

Each option changes one thing and keeps the rest as installed.

| | |
|---|---|
| `--statusline` / `--no-statusline` | gauge (default on) |
| `--sounds` / `--no-sounds` | kit sounds (default on outside Orca) |
| `--kaizen` / `--no-kaizen` | compaction gate and reminder where the project provides `kaizen` (default on) |
| `--tab-state` / `--no-tab-state` | tab marker (default off, see [its cost](#tab-marker)) |
| `--warn N` / `--alert N` | gauge thresholds (100000 / 200000) |
| `--defaults` | every default, no questions |
| `--replace` | overwrite a delivered file you edited |

### Editor

`qol-mini vscode` sets `terminal.integrated.tabs.title` in the workspace's
`.vscode/settings.json` for VS Code and Cursor.

| | |
|---|---|
| `--dry-run` | print what would change, write nothing |
| `--force` | write the setting again where it is already set |
| `--revert` | remove the setting |

### Update

```bash
pnpm dlx qol-mini@latest install --replace
pnpm dlx qol-mini@latest skills update .
```

Keeps your options. Without `--replace`, an edited file makes the installer stop
and write nothing. Your own sound files are never overwritten.

A project that runs its own setup is left alone with
[`.claude/qol-mini-off`](#leave-one-project-alone).

### Uninstall

```bash
pnpm dlx qol-mini uninstall
```

| `uninstall` | removes project hooks and plugin; skills and cache stay in the checkout |
|---|---|
| `skills remove kaizen .` | removes the managed skill and its unchanged project command |

### Clone or npm

| | From a clone | From npm |
|---|---|---|
| Needs | Node.js, git, Vite+ to build | Node.js |
| Install | `git clone`, then `./install.sh` | `pnpm dlx qol-mini install` |
| Skills in a project | `./install-skills.sh qa-pr <project>` | `pnpm dlx qol-mini skills install qa-pr <project>` |
| Update | `git pull && ./install.sh --replace` | `pnpm dlx qol-mini@latest install --replace` |
| Runtime | selected checkout | selected checkout; no clone required |

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| status line blank, no hook runs | the hooks name the absolute path of the Node that ran the installer; a version manager removed or replaced it | `pnpm dlx qol-mini@latest install --replace` |
| `install` stops and names files | a delivered file was edited | `--replace` overwrites it |
| no tab marker | one of its [three requirements](#tab-marker) is missing | `qol-mini vscode`, `install --tab-state`, a new session |
| no sound | no player on `PATH` | see [Sounds](#sounds) |

## OpenCode

| Feature | In Claude Code | In OpenCode |
|---|---|---|
| Skills | `.claude/skills/<name>` links to `.agents/skills/<name>`; `/name` | `.agents/skills/<name>`; loaded by the agent or `@name` |
| Project Kaizen | `/kaizen` from the project skill | `/kaizen` from `.opencode/commands/kaizen.md` |
| `/compact` gate | a `PreCompact` hook | the plugin's `/compact` entry waits for review; the built-in entry compacts ungated |
| [Sounds](#sounds) outside Orca | hook | TUI plugin; `attention.sound: false` prevents duplicate playback |
| Tab marker | a hook emits the title sequence | `/dev/tty` and `terminal.title: false`; unavailable on native Windows |
| Context gauge | the status line | OpenCode's own footer |

## Harmonize

One repo, both agents. The first run picks the source of truth, the side
the repo already uses; every run converts that side to the other one.
Targets Claude Code 2.1.277+ and OpenCode 2.1+.

```bash
qol-mini harmonize /path/to/my-project        # plan, show, write
qol-mini harmonize /path/to/my-project --dry-run
qol-mini harmonize /path/to/my-project --only rules   # one slice first
qol-mini harmonize /path/to/my-project --references --dry-run
qol-mini harmonize /path/to/my-project --extract 2-4,7 --reflow --dry-run
qol-mini harmonize check /path/to/my-project  # 0 in sync, 1 update or missing lock, 2 drift or conflict
qol-mini harmonize undo /path/to/my-project --dry-run
qol-mini harmonize scan ~/workspace          # list repos, write nothing
```

| Converts | Claude Code | OpenCode 2.1 |
|---|---|---|
| Rules | `CLAUDE.md` | `AGENTS.md`, the canonical file; a file importing the other is merged; `--rules bridge\|symlink` for the exceptions |
| Permissions | `permissions` in settings.json | `permissions` array in opencode.json; a legacy `permission` map is read |
| Commands | `.claude/commands/*.md` | `.opencode/commands/*.md`; `context: fork` <-> `subagent` |
| Agents | `.claude/agents/*.md` | `.opencode/agents/*.md`; a `tools` list stays an allowlist |
| MCP | `.mcp.json`, `${VAR}` | `mcp.servers` in opencode.json, `{env:VAR}`; legacy flat entries are read |
| Models | `opus`, `sonnet`, `haiku`, `fable` | `anthropic/claude-*`; an unmapped model is omitted and named |
| Skills | `.claude/skills/<name>` → `../../.agents/skills/<name>` | `.agents/skills/<name>/SKILL.md` |
| Hooks | settings.json | reported with their plugin event or hook |

| | |
|---|---|
| `--from claude\|opencode\|auto` | the source of truth: detected on the first run, kept after; `auto` detects again |
| `--rules pure\|bridge\|symlink` | what CLAUDE.md becomes: gone (default), `@AGENTS.md`, or a symlink; kept on a re-run |
| `--references` | repair root `CLAUDE.md` references in Markdown and comment lines; automatic on migration to `pure` |
| `--extract 2-4,7` | move selected `##` sections by position to `AGENTS.reference.md`, keep the headings and links in `AGENTS.md` |
| `--reflow` | split long top-level rule bullets at sentence boundaries |
| `--only rules,perm,mcp,commands,agents,skills,lsp` | select slices; default: all |
| `--only lsp` | [Project LSP inventory](docs/lsp.md), included in `harmonize` and `harmonize check`; add `--user-lsp` for optional read-only user declarations |
| `--only lsp --languages rust,typescript --probe` | test the two language servers used by this repository |
| `--only lsp --probe` | check diagnostics directly from servers on `PATH`; agent usage remains unverified |
| `check` | compare the lock and dry run; report pending conversions, invalid YAML and Git portability warnings |
| GSD | skip agents and commands listed in either installer manifest; report version differences |
| Shared skills | default: one directory per name, one relative symlink for Claude Code; different trees block the run, including `--replace` |
| Windows | enable directory symlinks and Git `core.symlinks` |
| `--replace` | settle a CLAUDE.md/AGENTS.md conflict, overwrite a generated file edited by hand, override a stricter legacy permission |
| Existing config | `opencode.json(c)`, `settings.json`, `.mcp.json` are patched in place: comments, key order and indent kept |
| Lossy | every key, rule or server with no counterpart is named in the output, never dropped silently |
| `.gitignore` | a kept file git ignores (AGENTS.md, a generated file, the lock) is named with the rule that ignores it, after every run |
| Re-run | idempotent: a repo in sync writes nothing |
| The lock | a `harmonize` section in `.claude/qol-mini.lock.json`, commit it |
| `undo` | replays every run backwards; a file edited since is left in place unless `--replace`; `--dry-run` lists the steps |
| Backups | `.claude/.qol-mini-cache/harmony/` |
| Output | `--json`, `--dry-run`, `-y`, `--cwd` |

Details: [docs/harmonize.md](docs/harmonize.md).

## Vitals

One repo, audited for both agents. Reads; writes only under `--fix`.

```bash
qol-mini vitals /path/to/my-project              # every gate
qol-mini vitals agents-md /path/to/my-project    # one gate
qol-mini vitals skills /path/to/my-project
qol-mini vitals /path/to/my-project --repo-only  # CI: skip the parent directories and home
qol-mini vitals /path/to/my-project --json       # one JSON object per gate
qol-mini vitals /path/to/my-project --fix --dry-run  # name the commands the findings call for
qol-mini vitals /path/to/my-project --fix        # run them, audit again
```

| Gate | Probes | Checks | Review skill |
|---|---|---|---|
| `agents-md` | `AM01`–`AM21` | `AGENTS.md` is the rules file and no `CLAUDE.md` hides it; size budgets as each agent loads it; nested and parent instruction files; imports, paths and links resolve; structure and emphasis | `agents-md-review` |
| `skills` | `SK01`–`SK20` | skills live where both agents load them; one copy per name; frontmatter both agents parse, no field an agent ignores; description and body within length; links resolve; scripts named, package commands pinned, injected commands pre-approved | `skills-review` |

| | |
|---|---|
| Exit status | 0 no repository probe failed · 1 one failed · 2 the repository cannot be read; with several gates, the highest |
| Output | one line per probe, `[pass\|warn\|fail\|n/a] ID evidence: message`, a `fix:` line under a `warn` or a `fail`, a `run:` line when a `qol-mini` command applies the fix, a summary per gate |
| `--fix` | runs each `run:` command once (`harmonize`, `skills install`), then audits again; exit status of that audit, 1 at least when a command refused |
| Scopes | project only; `--repo-only` is accepted for compatibility |
| Gate or path | a first word naming a gate picks it: `skills` is the gate, `./skills` the directory |
| Review | `qol-mini skills install agents-md-review skills-review /path/to/my-project`; at most five `ADD`, `CUT`, `MOVE`, `REWORD` edits, advisory, applied on a yes |
| Runtime | Rust probes built for `wasm32-wasip1`, run by the CLI: no binary per platform, no dependency |

Details: [docs/vitals.md](docs/vitals.md).

## Context gauge

Fills toward the **alert threshold**, not the window: on a 1M model, 200k is 20%
of the window and a window-relative bar would look empty when you should worry.
Past the threshold it reads `! 250/200k`.

Thresholds: `--warn`, `--alert`, or `CC_CONTEXT_WARN` / `CC_CONTEXT_ALERT` in the
`env` block of `settings.json`.

## Sounds

| Terminal | Sound source |
|---|---|
| Orca | Orca → Settings → Notifications; both agents skip kit playback |
| VS Code, Cursor and other terminals | `.claude/qol-mini/sounds/needs-you.wav` for input, `done.wav` for completion or manual `/compact` |
| OpenCode | one completion per visible parent session and user message after 800 ms of quiet; skip running children |
| Claude Code | a final question triggers `needs-you`; background tasks and scheduled work suppress completion |
| Linux | `paplay`, `pw-play`, `aplay`, `ffplay`, `mpv` or `play` |
| WSL | OpenCode uses `powershell.exe` when available; otherwise Linux players. Claude Code uses Linux players |
| macOS / Windows | `afplay` / PowerShell `Media.SoundPlayer` |
| Replace / restore | replace either WAV; delete it and run `qol-mini install` to restore it |

## Tab marker

```
🟢 api-server    🔴 web-client    🟡 docs
```

| Marker | Meaning |
|---|---|
| 🟢 | working — includes subagents, background tasks, a running `/compact` |
| 🔴 | blocked on you — permission, question, choice, API error, usage-limit wait |
| 🟡 | idle |

Red fires the moment a permission dialog appears, not six seconds later.
Markers: `CC_TAB_WORKING`, `CC_TAB_BLOCKED`, `CC_TAB_IDLE` in the `env` block.

**Cost**: the editor setting `terminal.integrated.tabs.title: ${sequence}` applies
to every terminal. A zsh tab shows `you@host:~/long/path` instead of `zsh`. Fix in
`.zshrc`, after `source $ZSH/oh-my-zsh.sh`:

```zsh
ZSH_THEME_TERM_TITLE_IDLE="%1~"
```

Or undo the setting: `qol-mini vscode --revert`.

**Known gap**: Esc, or refusing a permission, fires no hook. The tab keeps its last
marker until your next message.

**Needs all three**, none reports its absence: the editor setting above
(`qol-mini vscode`), `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1` in the `env` block
(`install --tab-state`), and a new session. Claude Code's own animated title wins
otherwise.

Not possible: coloring the tab icon. VS Code exposes no sequence for it
([anthropics/claude-code#56925](https://github.com/anthropics/claude-code/issues/56925)).

## Kaizen

```sh
qol-mini skills install kaizen .  # enable review in this project
```

| Step | Project Kaizen |
|---|---|
| 1 | updates `TODO.md`, an index under 100 lines: where the session stopped, one line per item left; an item that needs context gets `todo/<slug>.md`; done items and their files are removed, links checked |
| 2 | proposes at most three items, one message each, in an ASCII block with a one-sentence TLDR: `ADD` a line it had to work around the lack of, `CUT` one that earns nothing, `MOVE` one loaded at the wrong moment, `REWORD` one it misread; you answer yes or no; none is normal |
| 3 | proposes the handoff lines at the top of the rules file (`AGENTS.md`, else `CLAUDE.md`), the split of an oversized `TODO.md`, and a merge of `SESSION_STATE`-style files |
| 4 | releases the block: `/compact` goes through, once |

With project Kaizen enabled, the agent is told to read `TODO.md` after compaction when it exists: a
`SessionStart` hook in Claude Code, a reminder from the plugin in OpenCode.

Automatic compaction is never blocked. After review, `npm --prefix .claude/qol-mini run release`
uses the local runtime offline. Start in the session directory; for a subdirectory,
use the absolute path to the checkout's `.claude/qol-mini` as the prefix. In OpenCode the
built-in `/compact` entry is beyond a plugin: it compacts ungated, and the
plugin's own entry is the one that holds back.

## Skills

Shipped in the package: `agents-md-review`, `css-modern`, `datastar`, `npm-vulnerability-check`, `qa-pr`, `skills-review`, `vp`, `kaizen`.
`qol-mini` below is `pnpm dlx qol-mini`, or `./scripts/qol-mini.sh` from a clone.

```bash
qol-mini skills install qa-pr ./my-project    # into ./my-project/.agents/skills/qa-pr
qol-mini skills install ./my-project          # Kaizen and managed skills preselected; without a console, managed skills only
qol-mini skills update ./my-project           # merge the kit's changes, keep local edits
qol-mini skills install --replace ./my-project   # take the kit's version of every edited file
qol-mini skills list ./my-project             # alias: ls
qol-mini skills check ./my-project            # exit 0 ok, 1 update, 2 modified, 3 tampered
qol-mini skills check --frozen ./my-project   # also re-render the template, compare it to the lock
qol-mini skills remove qa-pr ./my-project     # alias: rm
qol-mini skills catalog                       # approved third-party revisions, offline
qol-mini skills catalog sync --dry-run        # preview the central catalog
qol-mini skills catalog sync                  # refresh approvals, no project writes
qol-mini skills install brand-guidelines ./my-project
qol-mini skills outdated ./one ./two --upstream --json
qol-mini skills update --fleet ./one ./two --dry-run
```

| | |
|---|---|
| Project argument | any argument holding `/` or `\`, or `.`; none: the git root above the current directory |
| `--cwd <dir>` | the directory a relative project, or the git root lookup, starts from |
| Scope | project only; the kit never installs, scans, tracks or removes global skills |
| Existing personal copies | agents can still load them; move conflicting copies out of the agent's skill directories yourself |
| `{{NAME}}` in a skill | asked once, then read from the lock; `QOL_MINI_ANSWER_<NAME>` answers without a prompt |
| A native skill you edited | three-way merge; conflict markers when both sides changed a line; `--conflict rej\|ours\|theirs` |
| [Third-party documents](docs/skills.md#third-party-catalog) | GitHub commit, license, checksums; local changes block replacement unless `--replace` |
| `-y`, `--dry-run`, `--json` | no prompt · preview only · machine output for `list`, `catalog`, `outdated` |
| Commit | `.agents/skills/`, `.claude/skills/` links and `.claude/qol-mini.lock.json` |
| Private skills | skills rendered with secrets stay under `.claude/skills/`, ignored by Git |
| Never commit | `.claude/qol-mini.local.json`: secret answers, gitignored by the installer |

Details: [docs/skills.md](docs/skills.md).

## Linters and managed skills

A formatter or linter that rewrites a managed skill makes `skills check` exit 2 and the next
`skills update` conflict. `skills install` and `skills check` print the paths to ignore and
the tools configured at the project root. The kit writes no linter config.

| Tool | Ignore the path in |
|---|---|
| Prettier | `.prettierignore` |
| ESLint | a config object holding only `ignores`, in `eslint.config.*` |
| Biome 2 | `files.includes`, negated: `"!.agents/skills/<name>"`, `"!.claude/skills/<name>"` |
| Biome 1 | `files.ignore` |
| Oxlint | `ignorePatterns` in `.oxlintrc.json` |
| Oxfmt | `ignorePatterns` in `.oxfmtrc.json` |
| Vite+ | `fmt.ignorePatterns` and `lint.ignorePatterns` in the root `vite.config.ts` |
| Stylelint | `.stylelintignore` |
| markdownlint | `.markdownlintignore`, or `ignores` in `.markdownlint-cli2.jsonc` |
| dprint | `excludes` in `dprint.json` |
| lint-staged, lefthook, husky | the glob of each command that formats or fixes |

Prompt for an agent, to paste in the project:

```text
This project installs skills with qol-mini. The managed ones are the keys of "skills" in
.claude/qol-mini.lock.json. They are vendor files: no
formatter and no linter of this project may rewrite or report them.

1. List the managed skills: read .claude/qol-mini.lock.json.
2. Find every tool that formats or lints files here. Look at the root and at each workspace
   package for: .prettierrc*, prettier.config.*, .prettierignore, eslint.config.*,
   biome.json(c), .oxlintrc.json, .oxfmtrc.json, vite.config.* with a fmt or lint block,
   .stylelintrc*, stylelint.config.*, .markdownlint*, dprint.json, .editorconfig-driven
   formatters, and the commands in package.json scripts, Makefile, lint-staged, lefthook.yml,
   .husky/ and the CI workflows.
3. For each tool, ignore .agents/skills/<name>/ and .claude/skills/<name>/ for each managed
   skill using that tool's own ignore mechanism. Never ignore a whole skill root: the skills
   written by hand in this project stay linted and formatted. Keep the existing entries and
   comments. Add a one-line comment saying the path is managed by qol-mini.
4. If a command passes either root explicitly (a script, a hook glob), check that the
   tool's ignore file still applies to it; if it does not, narrow the command.
5. Verify: run each formatter in check mode and each linter over both roots, and show
   that no managed file is reported or changed. Then run
   `pnpm dlx qol-mini skills check .` and report its output.
6. If `skills check` says a managed skill is "modified on disk", do not reformat it back by
   hand. Show the diff against the kit's version with
   `pnpm dlx qol-mini skills install <name> . --dry-run` and ask whether the local changes
   are wanted, or whether `--replace` should restore the kit's files.
7. Change nothing else. Do not commit.
```

## Leave one project alone

```bash
mkdir -p <project>/.claude && touch <project>/.claude/qol-mini-off
```

| In that project | |
|---|---|
| `/compact` | never held back |
| after a compaction | nothing is injected |
| tab marker, sounds | silent |
| Project `kaizen` | still available on request |
| status line | still this one, unless the project sets its own `statusLine` |

Sessions started below the file are covered too. Remove the file to undo.

An empty file switches all of it off. A file that names features switches off those only:

```bash
echo kaizen > <project>/.claude/qol-mini-off         # marker and sounds stay
echo "tab sounds" > <project>/.claude/qol-mini-off   # the kaizen review stays
```

| Word | Switches off |
|---|---|
| `kaizen` | the `/compact` block, the `TODO.md` reminder after a compaction |
| `tab` | the tab marker |
| `sounds` | the sounds |

Skills are never concerned: they are files in the project. The OpenCode plugin
asks the same file the same questions: one opt-out covers both agents.

## Files

```
<project>/.claude/qol-mini/
├── statusline-context.mjs
├── hooks/tab-state.mjs
├── hooks/precompact-kaizen.mjs
├── sounds/{play.mjs,needs-you.wav,done.wav,silent.wav}
├── state/                      kaizen tokens, one per project directory
└── package.json                private npm release script

<project>/.opencode/plugins/qol-mini/  service and TUI plugin

<project>/.agents/skills/<name>/  shared skill files
<project>/.opencode/commands/kaizen.md  project /kaizen command
<project>/.claude/
├── settings.local.json         statusLine + hooks, merged
├── skills/<name>               relative link to ../../.agents/skills/<name>
├── qol-mini.lock.json          what was installed, with hashes and answers
└── qol-mini.local.json         secret answers, mode 0600

<project>/.claude/.qol-mini-cache/  templates, skill backups, catalog and harmonize backups
```

## Develop

```bash
mise install      # Rust, the wasm32-wasip1 target, cargo-deny, cargo-llvm-cov
cargo xtask setup # the coverage nightly
vp install
vp run ready      # Rust checks, WASI and native builds, format, lint, types, line limits, tests, build, pack check
```

`cargo xtask check` needs a running docker daemon.

| CI job (`.github/workflows/test.yml`) | Runs on | Checks |
|---|---|---|
| `vitals` | Linux | `cargo xtask check`: format, clippy, tests, docs, cargo-deny, container tests, 90% branch coverage |
| `ready` | Linux, macOS; Linux under Node 22.18.0 | WASI and native builds, then the TypeScript gates of `vp run ready` |
| `test-windows` | Windows | `vp run -r test`; reported, not gating |
| `install-cycle` | Linux, macOS, Windows | the built CLI on a real runner: install, update with `--replace`, a delivered hook run alone, a skill installed and checked, `vitals skills` on that project, uninstall leaving `settings.json` empty |

Release: [docs/release.md](docs/release.md).

## Verified where

| Where | What |
|---|---|
| Linux x64 | Native skill job: project fixtures, Git exclusions, relative links, undo and injected link failures |
| WSL2 (terminal and Claude Code), Node 24 | the test suite; install, update, uninstall and skills install against throwaway directories, from a clone and from npm through `pnpm dlx` |
| CI: Linux, macOS | the test suite |
| CI: Linux, macOS, Windows | install, update, a delivered hook run alone, a skill installed and checked, `vitals skills` on that project, uninstall |
| CI: Linux | the Rust gates' own chain: tests, container tests, branch coverage |
| WSL2 | `qol-mini vitals` against the native binaries: same output and exit status on six trees, both gates, both scopes |
| WSL2, VS Code, a live session | the tab marker, the sounds, `/compact` held back then released by `/kaizen` |
| WSL2, the OpenCode service and TUI, live sessions | plugin loading, tab markers, compaction token, modal and toast |
| Linux, OpenCode 2.6.7, isolated service | local plugin and `/kaizen` visible in TUI; npm release script tested offline with pnpm `devEngines` and release-age policy |
| WSL2, Node 24 | `harmonize --dry-run` on four real repos (this kit and three legacy-layout repos, one of them a monorepo) and `harmonize scan` over a 24-repo workspace |
| WSL2, OpenCode 2.1.2, isolated `HOME` and `XDG_*` | a harmonized Claude Code repo loads in OpenCode: the `permissions` and `mcp.servers` in `debug config`, the agent and its allowlist in `debug agents`, the command in `GET /api/command` |
| CI: Windows | the `vitals` tests: both gates, the `agents-md` output equal to the native one |
| WSL2, Claude Code and OpenCode 2.3.0, headless | each review skill from an installed copy: it loads, runs `npx qol-mini vitals <gate>`, returns its first block |
| Nowhere yet | a repository and a home directory on two Windows drives; sounds on macOS and native Windows; editor settings on native Linux, macOS, Windows; a `harmonize` write followed by live sessions in both agents — the dry-runs and the suite are the proof so far |

## Related

- [franzvill/claude-code-tab-title](https://github.com/franzvill/claude-code-tab-title) — two-state tab title, plugin, writes to `/dev/tty`
- [LiveNL/tmux-claude-status-tabs](https://github.com/LiveNL/tmux-claude-status-tabs) — four states on tmux, catches Esc via the transcript
- [dimokol/claude-notifications](https://github.com/dimokol/claude-notifications) — VS Code extension, focus button on the notification
- `claude agents` — built-in view of which session needs input, in its own screen
- [Hooks reference](https://code.claude.com/docs/en/hooks) · [Status line](https://code.claude.com/docs/en/statusline)
