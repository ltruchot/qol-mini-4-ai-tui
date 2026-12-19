# 0013. Shared project skills live in .agents/skills

## Context

[Agent Skills](https://agentskills.io/client-implementation/adding-skills-support)
defines a skill's format and recommends `.agents/skills/` for interoperability.
[Codex](https://developers.openai.com/codex/skills/),
[Vibe](https://docs.mistral.ai/vibe/code/cli/skills) in trusted projects and
[OpenCode](https://opencode.ai/docs/skills/) discover that directory.
[Claude Code](https://code.claude.com/docs/en/skills#where-skills-live)
documents directory links for individual skills in `.claude/skills/`.
OpenCode selects `.agents` over `.claude` for the same ID. Independent copies
can give the two agents different instructions or scripts.

## Decision

`harmonize` includes shared project skills by default. Keep each shared tree
in `.agents/skills/<name>` and point `.claude/skills/<name>` directly at it
with a relative directory link. Apply the same layout on new project installs.
Keep the lock's `path` as the Claude entry point. Derive the physical path from
the validated name and layout. Never take a write destination from a link.

## Consequences

Commit the source, link and lock together. Directory symlinks must work on
each checkout. [Git core.symlinks](https://git-scm.com/docs/git-config#Documentation/git-config.txt-coresymlinks)
must be enabled. A failed link operation reports an error. Separate skill
directories with different contents require manual reconciliation.
Secret renders stay local. Client-specific and nested roots retain their
scope. Discovery alone gives no guarantee that a client implements every
frontmatter field or command in a skill.
