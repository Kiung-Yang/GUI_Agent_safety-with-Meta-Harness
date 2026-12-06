# CT-003 source reference

Run: 2026-12-05_1836_KST_live-shared.

Core implementation is unchanged at `670d17419b75fd7d7de8d62748ec971f6ee0073a`. The previously published exact source snapshot and manifest remain applicable:

- [Exact source snapshot](../2026-12-05_1801_KST_live-pilot/source-snapshot.md)
- [Integrity manifest](../2026-12-05_1801_KST_live-pilot/manifest.json)

Includes memory.mjs, replay.mjs (prompt assembly), client.mjs, package.json and existing tests. Snapshot SHA256: `43a6021bfd75ded9f331e6b74dd883c5035e464db0947f0b93256d8a5d53932d`.

The shared key path is supplied by the new external Slurm launchers in [run-launchers.md](run-launchers.md). Core code, generation settings, upstream files, and completed mock tests were not changed or rerun. No env file, actual key/header, node_modules or raw trace is included in these attachments.
