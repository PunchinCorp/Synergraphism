# Synergraphism

An unofficial source map. Start at **Ascension Speed**, search by name or internal identifier, and follow the arrows to inputs or effects. Each direct relationship explains what changes and links to the exact lines of game code. The URL fragment identifies the selected node, so you can share a location.

## Scope

The first map includes every factor in the pinned base Ascension Speed product, all three exponent-spread sources, and selected downstream mechanics: both ascension timers, cube-family payouts, ascension count, Octeracts, Auto-Ascension, Rune EXP, and history. One Mind is mapped as separate conditional relationships, not as an unconditional speed buff. This is not a simulator, a complete reward breakdown, or a promise that all mapped paths are active in the same save.

## Run locally

From the project folder: `python -m http.server 8008 --directory docs`. Then open <http://localhost:8008/>. Opening `index.html` directly is not supported because browsers restrict local module and data requests. No package install or build step is needed. Tests: `node --test` (Node 22).

## Publish on GitHub Pages

The static site lives in `docs/`. In [repository Pages settings](https://github.com/PunchinCorp/Synergraphism/settings/pages), choose **Deploy from a branch**, branch **main**, folder **/docs**. No custom GitHub Actions workflow or build secret is needed. After deployment, verify the reported URL and a direct link such as `#one-mind`. Only put public site assets in `docs/`; never add game saves, harness files, credentials, or local configuration.

Treat publishing access as write access to the public site. Keep `main` protected and review changes to `docs/`, publishing settings, and any future workflow files. Collaborator-only PRs are not a substitute for those controls. If CI is added later, keep test jobs read-only and secret-free, and never execute PR-controlled code in a privileged `pull_request_target` or deployment job.

## Extend the map

1. Review the executed game formula at a pinned upstream commit. If updating the snapshot, re-check all existing source anchors against that same commit before changing `revision` in `docs/mechanics.json`.
2. Add nodes with a stable `id`, display `label`, `group`, scope-specific `note`, and search `aliases` (game terms or code identifiers). Keep IDs stable so shared URLs keep working.
3. Add directed edges from input to consumer. Record a `kind` (`factor`, `conditional`, `penalty`, `reads`), what the connection does in `note`, and the source file and line(s) in `source` (for example `Helper.ts#L369-L379`). Put gates and state-dependent behavior in the note. Multi-step effects should be represented by paths, not collapsed into misleading direct edges.
4. Run the tests and open the changed nodes in a browser. The diagram shows shortest upstream and downstream routes; the lists under it show every mapped immediate edge. A mechanic can appear on both sides if it participates in a feedback loop.

Each Stats for Nerds section has a graph entry. The [coverage inventory](STATISTICS-COVERAGE.md) distinguishes curated explanations from source-mapped calculations. Source-mapped edges show code reads and calls, not necessarily unconditional or monotonic bonuses. To regenerate that layer from the pinned Git objects, run `npm ci`, `node tools/extract-source.mjs ../synergism`, and `python tools/audit_sources.py ../synergism`. Publishing and browsing do not require npm or the game checkout.

The audit reports catalog entries with mapped relationships, entries with only source references, entries with neither, and entries with figures on at least one link. It scans pinned TypeScript for literal catalog-state reads and registered effect calls with literal or enum keys. It groups references by entry and enclosing source location. Those references can include UI, prerequisites, and purchase logic; they do not establish gameplay effects. Computed indices, indirect lookups, and formula-input derivations require separate tracing.
