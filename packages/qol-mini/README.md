# qol-mini

Kit for [Claude Code](https://code.claude.com) and
[OpenCode](https://opencode.ai): hooks and a status line for every project,
skills per project, one repo harmonized for both agents, one repo audited for
both agents. One install wires both agents.

| Command | Scope | Does |
|---|---|---|
| `qol-mini install --project .` | project | hooks, status line, sounds, tab marker, Kaizen gate and OpenCode plugin; no user configuration writes |
| `qol-mini skills install kaizen .` | project | `/kaizen` for both agents; preselected during interactive setup in a Git checkout |
| `qol-mini skills install qa-pr ./my-project` | project | renders shared skills into `.agents/skills/` with links in `.claude/skills/`; merges local edits on update |
| `qol-mini skills catalog sync` | project cache | refreshes approved third-party document revisions |
| `qol-mini skills outdated ./one ./two --upstream` | projects | compares installed, approved and upstream revisions |
| `qol-mini skills update --fleet ./one ./two --dry-run` | projects | previews updates to managed skills |
| `qol-mini vitals ./my-project` | repo | audits the rules file and the skills as each agent loads them; reads only, exit 1 when a probe fails; `--fix` runs the `qol-mini` commands the findings name |
| `qol-mini harmonize ./my-project` | repo | converts rules (`AGENTS.md`), permissions, commands, agents and MCP between the two agents |
| `qol-mini harmonize ./my-project --references --dry-run` | repo | previews root rules reference repairs in Markdown and comments |
| `qol-mini harmonize ./my-project --extract 2-4,7 --reflow --dry-run` | repo | previews moving selected sections to `AGENTS.reference.md` and splitting long bullets |

```bash
pnpm dlx qol-mini install
pnpm dlx qol-mini skills install kaizen .
pnpm dlx qol-mini --help
```

Node.js 22.18+. Documentation:
[github.com/ltruchot/qol-mini-4-ai-tui](https://github.com/ltruchot/qol-mini-4-ai-tui#readme).
