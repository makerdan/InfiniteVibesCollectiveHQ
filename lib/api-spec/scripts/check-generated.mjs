import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = path.resolve(packageDir, "..", "..");
const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "api-contract-check-"));
const generatedTrees = [
  {
    label: "React API client",
    committed: path.join(projectRoot, "lib", "api-client-react", "src", "generated"),
    generated: path.join(temporaryRoot, "api-client-react", "src", "generated"),
  },
  {
    label: "API Zod schemas",
    committed: path.join(projectRoot, "lib", "api-zod", "src", "generated"),
    generated: path.join(temporaryRoot, "api-zod", "src", "generated"),
  },
];

function listFiles(directory, relativeTo = directory) {
  try {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return listFiles(fullPath, relativeTo);
      }
      return [path.relative(relativeTo, fullPath)];
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function compareTree({ label, committed, generated }) {
  const committedFiles = new Set(listFiles(committed));
  const generatedFiles = new Set(listFiles(generated));
  const differences = [];

  for (const relativePath of [...new Set([...committedFiles, ...generatedFiles])].sort()) {
    const committedPath = path.join(committed, relativePath);
    const generatedPath = path.join(generated, relativePath);

    if (!committedFiles.has(relativePath)) {
      differences.push(`  missing checked-in file: ${committedPath}`);
    } else if (!generatedFiles.has(relativePath)) {
      differences.push(`  stale checked-in file: ${committedPath}`);
    } else if (!readFileSync(committedPath).equals(readFileSync(generatedPath))) {
      differences.push(`  changed: ${committedPath}`);
    }
  }

  return { label, differences };
}

try {
  const temporaryClientSrc = path.join(temporaryRoot, "api-client-react", "src");
  mkdirSync(temporaryClientSrc, { recursive: true });
  copyFileSync(
    path.join(projectRoot, "lib", "api-client-react", "src", "custom-fetch.ts"),
    path.join(temporaryClientSrc, "custom-fetch.ts"),
  );

  const result = spawnSync("pnpm", ["exec", "orval", "--config", "./orval.config.ts"], {
    cwd: packageDir,
    env: { ...process.env, API_CODEGEN_OUTPUT_ROOT: temporaryRoot },
    encoding: "utf8",
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    process.stderr.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
    process.exitCode = result.status ?? 1;
  } else {
    const results = generatedTrees.map(compareTree);
    const differences = results.flatMap(({ label, differences: treeDifferences }) =>
      treeDifferences.length
        ? [`${label}:`, ...treeDifferences]
        : [],
    );

    if (differences.length) {
      console.error("Generated API contracts are out of date:");
      console.error(differences.join("\n"));
      console.error("\nRun `pnpm --filter @workspace/api-spec run codegen` to regenerate them.");
      process.exitCode = 1;
    } else {
      console.log("Generated API contracts match the current OpenAPI specification.");
    }
  }
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
