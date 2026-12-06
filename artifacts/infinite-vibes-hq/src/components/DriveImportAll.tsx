import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, LoaderCircle } from 'lucide-react';
import { getGetDashboardQueryKey, getListDriveAssetsQueryKey, getListDriveGroupsQueryKey, getListSongsQueryKey, importDriveGroup } from '@workspace/api-client-react';
import { importDriveGroups, type ImportableDriveGroup, type ImportBatchProgress } from '../lib/drive-import-all';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from './ui/alert-dialog';

type Props = { groups: ImportableDriveGroup[]; disabled: boolean; onBusyChange: (busy: boolean) => void };

export function DriveImportAll({ groups, disabled, onBusyChange }: Props) {
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [progress, setProgress] = useState<ImportBatchProgress | null>(null);
  const [refreshError, setRefreshError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const lock = useRef(false);
  const stop = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stop.current = true; };
  }, []);

  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getListDriveGroupsQueryKey() }, { throwOnError: true }),
      queryClient.invalidateQueries({ queryKey: getListDriveAssetsQueryKey() }, { throwOnError: true }),
      queryClient.invalidateQueries({ queryKey: getListSongsQueryKey() }, { throwOnError: true }),
      queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }, { throwOnError: true }),
      queryClient.invalidateQueries({ predicate: (query) => typeof query.queryKey[0] === 'string' && /^\/api\/songs\/\d+$/.test(query.queryKey[0]) }, { throwOnError: true }),
    ]);
  };
  const retryReload = async () => {
    setRefreshing(true);
    try { await reload(); setRefreshError(false); }
    catch { setRefreshError(true); }
    finally { if (mounted.current) setRefreshing(false); }
  };
  const start = async () => {
    if (disabled || !groups.length || lock.current || refreshError) return;
    const snapshot = groups.map(({ key, title }) => ({ key, title }));
    setConfirmOpen(false);
    lock.current = true;
    stop.current = false;
    setRunning(true);
    setStopRequested(false);
    setProgress({ total: snapshot.length, completed: 0, succeeded: 0, failed: [] });
    onBusyChange(true);
    try {
      await importDriveGroups(snapshot,
        (group) => importDriveGroup(encodeURIComponent(group.key), { title: group.title }, { signal: AbortSignal.timeout(60_000) }),
        (value) => { if (mounted.current) setProgress(value); },
        () => stop.current,
      );
      try { await reload(); }
      catch { if (mounted.current) setRefreshError(true); }
    } finally {
      lock.current = false;
      if (mounted.current) {
        setRunning(false);
        onBusyChange(false);
      }
    }
  };

  return <>
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogTrigger asChild><button type="button" className="btn btn-copper" disabled={disabled || running || !groups.length || refreshError} data-testid="button-import-all-drive">{running ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}{running ? 'Importing…' : 'Import All'}</button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Import all {groups.length} visible {groups.length === 1 ? 'group' : 'groups'}?</AlertDialogTitle>
          <AlertDialogDescription>Each group will create or link a catalog song record. Review these groupings before continuing. Passed groups are excluded, and Google Drive files will not be changed.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel data-testid="button-cancel-import-all">Cancel</AlertDialogCancel><AlertDialogAction disabled={disabled || running || !groups.length || refreshError} onClick={() => void start()} data-testid="button-confirm-import-all">Import {groups.length} {groups.length === 1 ? 'group' : 'groups'}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    {progress && <div className="drive-import-all-status" data-testid="status-import-all-drive">
      <p role="status">{running ? `Importing ${progress.completed} of ${progress.total} groups…` : `${progress.succeeded} ${progress.succeeded === 1 ? 'group' : 'groups'} imported. ${progress.failed.length} failed.${progress.completed < progress.total ? ` ${progress.total - progress.completed} not attempted.` : ''}`}</p>
      {running && <button type="button" className="text-link" disabled={stopRequested} onClick={() => { stop.current = true; setStopRequested(true); }} data-testid="button-stop-import-all">{stopRequested ? 'Stopping after current group…' : 'Stop after current group'}</button>}
      {!running && progress.failed.length > 0 && <details><summary>Groups that could not be imported</summary><ul>{progress.failed.map((group) => <li key={group.key}>{group.title}</li>)}</ul><p>Still-unimported groups remain available to review and retry.</p></details>}
      {refreshError && <div role="alert"><p>Imports have finished, but the lists could not be refreshed. Refresh the lists before importing again.</p><button type="button" className="text-link" disabled={refreshing} onClick={() => void retryReload()} data-testid="button-reload-import-all">{refreshing ? 'Refreshing…' : 'Refresh lists'}</button></div>}
    </div>}
  </>;
}
