export type DriveNameRecord = {
  id: string;
  name: string;
};

export type DriveGroupingSuggestion = {
  suggestedTitle: string;
  groupKey: string;
};

function normalizeGroupKey(title: string): string {
  return (
    title
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 180) || "untitled-recording"
  );
}

export function suggestDriveTitle(fileName: string): string {
  let title = fileName.replace(/\.[^.]+$/, "");
  title = title
    .replace(/^(?:\[[^\]]+\]\s*)+/g, "")
    .replace(
      /\s*[-_]\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\s*$/i,
      "",
    )
    .replace(/\s*[-_]\s*[0-9a-f]{24,}\s*$/i, "")
    .replace(/\s*[-–—]\s*(?:high|medium|low|ultra\s*hd)\s+quality.*$/i, "")
    .replace(/\s*[-–—]\s*to\s*edit\b.*$/i, "")
    .replace(/\s*\((?:mixea|fenix)\s+mastered\)\s*$/i, "")
    .replace(/\s*\((?:final\s+edit|remastered|remaster|mastered)\)\s*$/i, "")
    .replace(/[_\s]+/g, " ")
    .replace(/\s*[-–—]\s*$/, "")
    .trim();
  return title || fileName.replace(/\.[^.]+$/, "").trim() || "Untitled recording";
}

function removeConfirmedDuplicateNumber(
  title: string,
  exactTitleKeys: Set<string>,
  numberedTitleCounts: Map<string, number>,
): string {
  const match = title.match(/^(.*\S)\s+\((\d+)\)$/);
  if (!match) return title;
  const baseTitle = match[1]!.trim();
  const baseKey = normalizeGroupKey(baseTitle);
  if (exactTitleKeys.has(baseKey) || (numberedTitleCounts.get(baseKey) ?? 0) > 1) {
    return baseTitle;
  }
  return title;
}

function parseTrailingDescriptor(title: string) {
  const match = title.match(/^(.*\S)\s+\(([^()]*)\)$/);
  if (!match) return null;
  return {
    baseTitle: match[1]!.trim(),
    descriptorKey: normalizeGroupKey(match[2]!.trim()),
  };
}

/**
 * Produces conservative, reviewable group suggestions from exact title stems.
 * Parenthetical variants only collapse to a common song title when the base
 * title exists or at least two distinct variant labels share that base.
 */
export function buildDriveGroupingSuggestions(
  files: DriveNameRecord[],
): Map<string, DriveGroupingSuggestion> {
  const titles = files.map((file) => ({
    id: file.id,
    title: suggestDriveTitle(file.name),
  }));
  const exactTitleKeys = new Set(
    titles.map((file) => normalizeGroupKey(file.title)),
  );
  const numberedTitleCounts = new Map<string, number>();
  for (const file of titles) {
    const match = file.title.match(/^(.*\S)\s+\((\d+)\)$/);
    if (!match) continue;
    const baseKey = normalizeGroupKey(match[1]!.trim());
    numberedTitleCounts.set(
      baseKey,
      (numberedTitleCounts.get(baseKey) ?? 0) + 1,
    );
  }
  const adjustedTitles = titles.map((file) => ({
    id: file.id,
    title: removeConfirmedDuplicateNumber(
      file.title,
      exactTitleKeys,
      numberedTitleCounts,
    ),
  }));

  const variantsByBase = new Map<string, Set<string>>();
  for (const file of adjustedTitles) {
    const descriptor = parseTrailingDescriptor(file.title);
    if (!descriptor) continue;
    const baseKey = normalizeGroupKey(descriptor.baseTitle);
    const variants = variantsByBase.get(baseKey) ?? new Set<string>();
    variants.add(descriptor.descriptorKey);
    variantsByBase.set(baseKey, variants);
  }

  const eligibleBaseKeys = new Set<string>();
  for (const [baseKey, variants] of variantsByBase) {
    if (exactTitleKeys.has(baseKey) || variants.size >= 2) {
      eligibleBaseKeys.add(baseKey);
    }
  }

  return new Map(
    adjustedTitles.map((file) => {
      const descriptor = parseTrailingDescriptor(file.title);
      const canonicalTitle =
        descriptor &&
        eligibleBaseKeys.has(normalizeGroupKey(descriptor.baseTitle))
          ? descriptor.baseTitle
          : file.title;
      return [
        file.id,
        {
          suggestedTitle: canonicalTitle,
          groupKey: normalizeGroupKey(canonicalTitle),
        },
      ];
    }),
  );
}
