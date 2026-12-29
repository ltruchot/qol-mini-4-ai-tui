# Project language server audit

`qol-mini harmonize` and `qol-mini harmonize check` include the read-only LSP
inventory by default. It is advisory: an unavailable inventory yields `lspError`
without changing the repository verdict. `--only skills` skips it.
`qol-mini harmonize --only lsp` and `qol-mini harmonize check --only lsp`
run just this job, even without a project lock. Neither changes agent settings.

Only `--user-lsp` adds Claude Code's user settings, installed plugin records and the cached
official marketplace manifest under `CLAUDE_CONFIG_DIR` (default `~/.claude`).
The project files `.claude/settings.json` and `.claude/settings.local.json`
override user flags. `enabled` requires a user registration or a matching
project or local registration and an explicit enabled flag.
`unknown` means the manifest does not identify a matching server command.

With `--user-lsp`, the OpenCode column also includes `lsp` in `$XDG_CONFIG_HOME/opencode/opencode.json`
(default `~/.config/opencode/opencode.json`). `unset` means no declaration,
`requested` means `true`, and `declared` matches a command by executable name
or `mise exec -- <server>`. Root `opencode.json` and `.opencode/opencode.json`
overlay declarations by server name in that order. An `opencode.jsonc` file
yields `unknown-jsonc`. Parent configs and runtime overrides are outside this check.

For this checkout, `mise install` provisions `rust-analyzer` and `rust-src`.
Vite+ manages the TypeScript language server and its separate `tsserver`.
Use `mise exec -- vp node packages/qol-mini/dist/cli.js harmonize . --only lsp --languages rust,typescript --probe`
after building the CLI and native job. The language list limits execution;
each selected server must return a diagnostic for the probe to pass.

`qol-mini harmonize --only lsp --probe` starts known executables from absolute PATH entries with a temporary
working directory. Use a trusted PATH. The servers inherit the caller's
environment and may use their own caches. No command from a config is run.
Windows lookup covers `.exe` files only. Each server has eight seconds to
initialize and eight to publish an error for its own invalid sample.
`diagnostic` confirms a direct stdio exchange. A server using only pull
diagnostics can return `no-diagnostic`. Neither result establishes whether
an agent starts that server.

`--json` includes an `lsp` array with `language`, `server`, `claude`, `opencode` and
`probe`, plus `findings` with evidence and suggested actions. In a Go module
or workspace with a mise config, an explicit Go probe checks `mise which gopls`
in the target directory. On failure it can report the active Go version and
suggest a separate server pin. These queries disable mise hooks and automatic
installation. The job never installs tools or changes versions.

Inventory exits 0 on success. A probe exits 1 if a found server fails
or an explicitly enabled or declared server is missing. Other missing servers
are informational. Invalid arguments and unreadable inputs exit nonzero.
