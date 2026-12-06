---
name: Shared builds after merges
description: Distinguish stale composite declarations from genuinely missing generated API exports after a merge.
---

After merges, a leaf-package typecheck can report missing API exports that
already exist in generated source. Rebuild shared TypeScript declarations before
changing contracts or regenerating code.

**Why:** A merged API addition was present in source while the HQ leaf check used
old declarations. The root typecheck rebuilt dependencies and resolved the
missing-export errors without changing application source.

**How to apply:** Check the claimed export in current generated source first.
If it exists, run the root typecheck or shared-library build before diagnosing
the source as broken. A passing typecheck does not establish that the signed-in
preview works; check runtime health separately.
