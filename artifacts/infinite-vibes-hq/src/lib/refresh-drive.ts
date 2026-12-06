type RefreshDriveOptions<Folder extends { id: string }, Result> = {
  selectedFolder: Folder | null;
  findFolders: () => Promise<Folder[]>;
  indexFolder: (folderId: string) => Promise<Result>;
  reload: () => Promise<void>;
};

/** Resolve only the approved source, finish its scan, then reload index data. */
export async function refreshDrive<Folder extends { id: string }, Result>({
  selectedFolder, findFolders, indexFolder, reload,
}: RefreshDriveOptions<Folder, Result>) {
  let folder = selectedFolder;
  if (!folder) {
    const matches = await findFolders();
    if (matches.length !== 1) {
      throw new Error(matches.length
        ? 'More than one approved WAV folder was found. Select a folder before refreshing.'
        : 'The approved WAV folder was not found. Find and select it before refreshing.');
    }
    folder = matches[0];
  }
  const result = await indexFolder(folder.id);
  await reload();
  return { folder, result };
}
