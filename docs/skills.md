# Skills per project

`qol-mini skills <command> [names…] [project]`. The package ships native
templates from `packages/qol-mini/skills/` and an index of third-party documents.

## Scope

| Given | Target |
|---|---|
| an argument holding `/` or `\`, or `.` | that project: `<project>/.agents/skills/` with links in `.claude/skills/` |
| no project | the git root above the current directory, else the current directory |
| personal skills | outside the kit's scope, including checks and uninstall ([ADR 0015](adr/0015-skills-stay-in-the-project.md)) |

`--global` is rejected. Existing personal copies can still take precedence in an agent.
Review them yourself before moving any conflicting copy out of the agent's skill paths.
Install `kaizen` in each project that needs the compaction gate.
The interactive `qol-mini install` offers it by default in the current Git
checkout when the gate is enabled. The skill picker preselects it alongside
managed skills. Explicit skill names and unattended installs keep their scope.

`qol-mini skills install kaizen .` also adds `.opencode/commands/kaizen.md`.
Rerun it to supply a missing command. Commit the command with the skill and
lock. Existing commands stay in place. Removal deletes only an unchanged
command recorded by the kit (`skills.kaizen.kaizenCommand` in the lock).

## Commands

| Command | Does |
|---|---|
| `install <names…>` | renders each skill and writes it; a skill already installed is updated |
| `install` | on a console: a picker; otherwise every installed skill |
| `update [names…]` | merges native templates or replaces clean third-party copies |
| `update --fleet ./one ./two` | updates managed skills in each named project, in order; stops on the first error, earlier writes stand |
| `list`, alias `ls` | native and third-party skills and their status, plus directories written by hand |
| `catalog [sync]` | shows approvals; `sync` fetches the central catalog |
| `outdated [projects…]` | compares installed and approved revisions, exit 1 if different or unavailable; `--upstream` adds GitHub head differences without changing the exit status |
| `check` | one status per installed skill, and an exit code |
| `remove <names…>`, alias `rm` | deletes the directory, the lock entry and the secrets |

| Option | Effect |
|---|---|
| `--replace` | take the shipped version of every file edited locally; replace a directory the kit did not install |
| `--conflict inline\|rej\|ours\|theirs` | an edited file on update. `inline`: merge, conflict markers. `rej`: keep yours, write the shipped one beside it as `<file>.qm-rej`. `ours`: keep yours. `theirs`: same as `--replace` |
| `-y` | no prompt; a missing answer is an error |
| `--dry-run` | preview, write nothing |
| `--json` | `list`, `catalog` and `outdated` as JSON |
| `--frozen` | `check` also re-renders the template and compares it to the lock |
| `--cwd <dir>` | the directory a relative project, or the git root lookup, starts from |

Without a console, nothing is asked.

## Third-party catalog

```sh
qol-mini skills catalog sync --dry-run
qol-mini skills catalog sync
qol-mini skills install brand-guidelines ./one
qol-mini skills outdated ./one ./two --upstream --json
qol-mini skills update --fleet ./one ./two --dry-run
qol-mini skills update --fleet ./one ./two
qol-mini skills check ./one --frozen
```

`catalog` reads the newer of the bundled index and the project cache. `sync`
reads `catalog.json` from `ltruchot/qol-mini-4-ai-tui` on `main`, checks the
schema and increasing revision, and replaces the cache atomically. No project
changes. No npm release is needed for an approval. A failed sync leaves the
last index usable. `QOL_MINI_CATALOG` selects a trusted local file instead;
`QOL_MINI_BANK` alone disables the catalog. Neither override allows sync.

The approved source is a public GitHub directory at a full commit SHA.
`install` and `update` verify SHA-256 for each downloaded or cached file
and the normalized tree before writing. They copy the license and keep
placeholders literal. A source change requires removal first. Local edits
block updates unless `--replace` is explicit. `--dry-run` can download for
verification but writes neither project nor template cache. Commit the lock
and skill together. To roll back, restore both from the same Git commit.

`list` and `check` stay offline. `check --frozen` accepts a known historical
commit and tree while checking disk against the lock. An unknown revision
needs a catalog sync or manual review. `outdated` compares commit IDs for
third-party skills and template hashes for native ones. Only `--upstream`
queries GitHub for the newest commit affecting each managed skill directory.
Upstream is informational: only an approved revision can be installed.

### Maintaining approvals

`catalog.json` is the review boundary. Review the upstream source, license
and instructions. Each pin lists the exact paths, raw SHA-256 digests and
the kit's `hashTree` value. Only plain UTF-8 Markdown and text, including
the license, are accepted. Limits: 100 files, 1 MiB per file, 8 MiB total.
No executable files, symlinks, submodules, native manifests or inline command
expansion. This is a format check, not a judgment about the instructions.

`vpx scripts/catalog.ts` previews proposals. Add `--write` to update the
index. The daily `catalog.yml` job proposes the newest path commit at least
72 hours old by GitHub commit time, requires forward ancestry, and keeps
the previous commit and tree in `history`. A license change stops the job.
Review the linked comparison before merging. GitHub Actions needs permission
to create pull requests. The job updates only `automation/skill-catalog`.
See [ADR 0012](adr/0012-third-party-skills-are-versioned-dependencies.md).

## Placeholders

A skill declares them in `qol-mini.yaml`, beside `SKILL.md`. The file is not copied
into the project.

```yaml
version: 1
placeholders:
  - name: GITHUB_REPO          # {{GITHUB_REPO}} in any file of the skill
    prompt: GitHub repo owner/name
    pattern: "^[\\w.-]+/[\\w.-]+$"
  - name: DEFAULT_BRANCH
    prompt: Default branch
    default: main
  - name: PROD_TOKEN
    prompt: Token
    secret: true
skipIfExists:
  - notes.md                   # written once, never updated
```

| Field | Values |
|---|---|
| `type` | `string` (default), `url`, `path`, `enum` (with `options`), `boolean` |
| `default`, `pattern`, `secret` | optional |

- Only declared names are substituted. `{{OTHER}}`, `$ARGUMENTS` and `${CLAUDE_*}` stay as written.
- Answer order: the lock, then `QOL_MINI_ANSWER_<NAME>`, then `default`, then a prompt.
- A value holding `${CLAUDE_` is refused.
- `RELEASE_COMMAND` and `QOL_MINI_VERSION` are computed by the kit. `QOL_MINI_VERSION` is the
  kit version at install or update; `check --frozen` reads it from the lock. `RELEASE_COMMAND`
  is `npm --prefix .claude/qol-mini run release`. Run `qol-mini install` in each
  checkout to provide the offline script. The session directory comes from `INIT_CWD`.

## Files

| File | Holds | Commit |
|---|---|---|
| `.agents/skills/<name>/` | shared rendered skill | yes |
| `.claude/skills/<name>` | relative link to the shared skill, or private directory for secret renders | links only |
| `.claude/qol-mini.lock.json` | per skill: template hash, rendered hash, one hash per file, public answers | yes |
| `.claude/qol-mini.local.json` | secret answers, mode 0600 | no; the installer adds it to `.claude/.gitignore`, with the skill directory |
| `.claude/.qol-mini-cache/templates/` | templates as installed, the base of the merge | no |
| `.claude/.qol-mini-cache/backup/` | the previous state of each skill, one slot | no |

`harmonize` shares project skills without taking ownership. See [shared skills](harmonize.md#shared-skills).
The `skills` commands leave directories outside the lock in either root alone
without `--replace`.

## Update, per file

| File | Action |
|---|---|
| in `skipIfExists`, present | kept |
| absent on disk | written |
| unchanged since install | shipped version written |
| edited, text | three-way merge: installed template, disk, shipped template |
| edited, binary | kept, unless `--replace` |
| removed from the kit, unchanged | deleted |
| removed from the kit, edited | kept |
| on disk, never installed by the kit | kept |

- The write goes to a work directory, then two renames.
- The lock records the shipped render, not the disk: a merged local edit still reads as `modified on disk`.
- Without the cached template there is no merge base: an edited file becomes a conflict.

## Status and exit code

| Status | Meaning | Exit |
|---|---|---|
| up to date | disk matches the lock, lock matches the kit | 0 |
| update available | the shipped template changed | 1 |
| modified on disk | a file differs from what was installed | 2 |
| missing on disk | the directory is gone; `install` restores it | 2 |
| conflict markers present | an unresolved merge | 2 |
| not verified against the shipped template | `--frozen`, and the template changed | 2 |
| lock does not match template | `--frozen`: the lock was edited | 3 |

`check` exits with the highest code. A refusal or an error exits 1; a cancelled
prompt, 130.
