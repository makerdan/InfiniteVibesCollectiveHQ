export function allReviewGroupsExpanded(keys: string[], expanded: ReadonlySet<string>) {
  return keys.length > 0 && keys.every((key) => expanded.has(key));
}

export function toggleAllReviewGroups(keys: string[], expanded: ReadonlySet<string>) {
  return allReviewGroupsExpanded(keys, expanded) ? new Set<string>() : new Set(keys);
}

export function toggleReviewGroup(keys: string[], expanded: ReadonlySet<string>, key: string) {
  const next = new Set(keys.filter((key) => expanded.has(key)));
  if (next.has(key)) next.delete(key);
  else if (keys.includes(key)) next.add(key);
  return next;
}
