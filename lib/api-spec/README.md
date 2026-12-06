# API contract generation

The OpenAPI source is `lib/api-spec/openapi.yaml`. To regenerate the checked-in
React API client and server Zod schemas after changing the specification, run
this from the repository root:

```sh
pnpm --filter @workspace/api-spec run codegen
```

To validate that the checked-in generated files match the current
specification without changing them, run:

```sh
pnpm --filter @workspace/api-spec run check:generated
```

The check generates both output trees in a temporary directory and compares
them with the checked-in files, including generated type/schema files. It exits
with an error and lists missing, stale, or changed files when they differ.
