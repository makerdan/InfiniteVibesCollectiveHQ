---
name: Orval temporary outputs
description: Keep generated imports reproducible when Orval writes to a temporary workspace.
---

When validating Orval output in a temporary workspace, place required mutator source files inside that workspace and configure the mutator from its local path. Orval derives generated import paths from that configured path; pointing it at the real checkout can embed absolute paths in generated files.

**Why:** A temporary generation check should compare byte-for-byte equivalent output without mutating checked-in files or introducing machine-specific paths.

**How to apply:** When an Orval config redirects `output.workspace`, copy handwritten mutator inputs into the redirected workspace before generation and keep the configured mutator path relative to that workspace.
