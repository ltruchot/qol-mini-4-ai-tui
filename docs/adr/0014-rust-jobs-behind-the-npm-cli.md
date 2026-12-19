# 0014. Vite+ builds the npm CLI and its Rust jobs

## Context

The CLI must work from npm without Cargo. The audit host exposes a read-only
filesystem (ADR 0009). Sharing a skill requires directory moves, permission
checks and relative links on the user's actual filesystem.

## Decision

TypeScript collects arguments, prompts, launches jobs and displays results.
Put new domain decisions, validation, filesystem operations and recovery in
Rust. Port existing commands by operation, keeping one implementation per
operation. Apply ADR 0007 to every job.

Keep audits on the read-only WASI host. Ship writable jobs as native
executables in the same npm tarball. Select by Node platform and architecture.
Pass the project root as an argument and one JSON request on stdin. Return
one JSON result on stdout, with nonzero status on failure. Batch related
changes so Rust can validate the set before writing.

## Consequences

`skills-harmonizer` owns skill layout, template rendering, three-way file
updates, tree publication, rule layouts, imports, artifact verification,
harmonization writes and undo. TypeScript still prepares the conversion
plan for permissions, MCP, agents, commands and content edits, supplies
lock entry metadata and manages the external template cache. Rust verifies
the skill snapshot before replacing a tree or removing it.

One journal covers a harmonization or undo, or one managed skill change,
including the project lock. An exclusive `.qol-mini-writing` marker prevents
overlapping writers. On an I/O error, replay inverse operations in reverse
order. A failed rollback retains `.qm-rollback-*` for manual recovery.
Temp files and rename protect individual file replacements. Other readers
can observe intermediate states. A process kill or power loss requires
manual inspection. Cache writes are outside the project transaction.
Native jobs run with the caller's permissions.

Use `diffy` 0.4.2 for three-way merges. The 0.5 series depends on `foldhash`
under Zlib, outside the license list in ADR 0007. Use `base64` without
`simd-unsafe` for binary payloads in the JSON protocol.

Release builds cover Linux, macOS and Windows on x64 and arm64. Linux x64
uses musl; Linux arm64 uses the runner's GNU target. Each install downloads
all six executables. Local builds verify only the host artifact. Release
packaging requires every target. No job is downloaded on first use.
