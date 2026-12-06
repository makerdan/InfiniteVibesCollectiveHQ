type Group = { key: string; files: { id: string }[] };
export function captureSelectedFiles(groups: { key: string; files: { id: string; name: string }[] }[], selected: ReadonlySet<string>) {
  return groups.filter((group) => selected.has(group.key))
    .flatMap((group) => group.files.map(({ id, name }) => ({ id, name })));
}

export function captureGroupSelection(groups: Group[], selected: ReadonlySet<string>) {
  return groups.filter((group) => selected.has(group.key))
    .map((group) => ({ key: group.key, fileIds: group.files.map((file) => file.id).sort() }));
}
export function groupSelectionIsCurrent(
  selection: { key: string; fileIds: string[] }[], groups: Group[],
) {
  const current = captureGroupSelection(groups, new Set(selection.map((group) => group.key)));
  return selection.length >= 2 && JSON.stringify([...selection].sort((a, b) => a.key.localeCompare(b.key))) ===
    JSON.stringify(current.sort((a, b) => a.key.localeCompare(b.key)));
}
