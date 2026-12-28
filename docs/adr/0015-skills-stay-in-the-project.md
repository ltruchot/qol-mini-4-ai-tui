# 0015 — Skills stay in the project

## Context

Personal skills can shadow project skills. An agent's choice depends on its
discovery order. A repository audit must not inventory unrelated work.

## Decision

The project owns every skill, including `kaizen`. No kit operation installs,
enumerates, compares, updates or removes personal skills. `install` states the
boundary before asking about hooks. The project lock is the only skill inventory.
The catalog cache holds source revisions only.

The optional compaction hook and plugin require a Claude entry resolving to a
project file. The project skill supplies `/kaizen` through a local OpenCode
command in the same write transaction. No global command loads a skill by name.
`SK14` and `SK15` remain reserved as `n/a` (ADR 0008).
This supersedes the global delivery portion of ADR 0011.

## Consequences

Agents can still load personal skills independently. Users manage those copies
themselves. The kit removes its exact OpenCode command on upgrade and leaves
custom commands alone. A project without `kaizen` can compact without a review.
