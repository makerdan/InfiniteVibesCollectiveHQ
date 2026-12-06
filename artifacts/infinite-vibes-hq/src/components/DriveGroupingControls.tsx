import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { FolderPlus, LoaderCircle } from 'lucide-react';
import { useCombineDriveGroups, type DriveGroup, type DriveGroupSelection } from '@workspace/api-client-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from './ui/form';
import { captureGroupSelection, captureSelectedFiles, groupSelectionIsCurrent } from '../lib/drive-group-selection';

const schema = z.object({ title: z.string().trim().min(1, 'Name the combined group.').max(240) });

export function DriveGroupingControls({ groups, selected, setSelected, blocked, onCombined }: {
  groups: DriveGroup[]; selected: Set<string>;
  setSelected: Dispatch<SetStateAction<Set<string>>>;
  blocked: boolean; onCombined: (group: DriveGroup) => void;
}) {
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<DriveGroupSelection[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<ReturnType<typeof captureSelectedFiles>>([]);
  const [error, setError] = useState('');
  const mutation = useCombineDriveGroups();
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { title: '' } });
  const validKeys = new Set(groups.map((group) => group.key));
  const selection = captureGroupSelection(groups, selected);
  const stale = open && !groupSelectionIsCurrent(snapshot, groups);

  useEffect(() => {
    setSelected((current) => {
      const next = new Set([...current].filter((key) => groups.some((group) => group.key === key)));
      return next.size === current.size ? current : next;
    });
  }, [groups, setSelected]);

  const submit = form.handleSubmit(({ title }) => {
    if (blocked || stale || mutation.isPending) return;
    setError('');
    mutation.mutate({ data: { title, groups: snapshot } }, {
      onSuccess: (group) => {
        setSelected(new Set()); setOpen(false); onCombined(group);
      },
      onError: (failure) => setError(failure.status === 409
        ? 'These suggestions changed. Close this form, refresh, and select them again.'
        : 'Could not save this group. Your selections have not been combined. Please try again.'),
    });
  });
  return <>
    <div className="drive-group-selection-tools" data-testid="drive-group-selection-tools">
      <span role="status" data-testid="text-selected-drive-groups">{[...selected].filter((key) => validKeys.has(key)).length} selected</span>
      <button ref={trigger} type="button" className="btn btn-copper" disabled={blocked || selection.length < 2}
        onClick={() => { setSnapshot(selection); setSelectedFiles(captureSelectedFiles(groups, selected)); form.reset({ title: '' }); setError(''); setOpen(true); }}
        data-testid="button-group-selected"><FolderPlus size={15} /> Group selected</button>
      {selected.size > 0 && <button type="button" className="btn btn-quiet" disabled={blocked} onClick={() => setSelected(new Set())} data-testid="button-clear-group-selection">Clear selection</button>}
    </div>
    <Dialog open={open} onOpenChange={(next) => { if (!mutation.isPending) setOpen(next); }}>
      <DialogContent className="drive-grouping-dialog" onCloseAutoFocus={(event) => { event.preventDefault(); if (trigger.current && !trigger.current.disabled) trigger.current.focus(); else document.querySelector<HTMLButtonElement>('[data-testid="button-toggle-all-review-groups"]')?.focus(); }}>
        <DialogHeader><DialogTitle>Group selected suggestions</DialogTitle>
          <DialogDescription>This saves one review group. It does not import a song or change any Drive files.</DialogDescription></DialogHeader>
        <p>{snapshot.length} suggestions · {snapshot.reduce((count, group) => count + group.fileIds.length, 0)} files</p>
        <section className="drive-grouping-file-preview" aria-labelledby="grouping-files-heading">
          <h3 id="grouping-files-heading">Selected files</h3>
          <div className="drive-grouping-file-scroll" role="region" aria-label="Selected filenames" tabIndex={0}>
            <ul data-testid="list-combined-group-files">{selectedFiles.map((file) => <li key={file.id}>{file.name}</li>)}</ul>
          </div>
        </section>
        <Form {...form}><form onSubmit={submit}>
          <FormField control={form.control} name="title" render={({ field }) => <FormItem><FormLabel>Group name</FormLabel><FormControl><input {...field} className="text-input" maxLength={240} autoFocus disabled={mutation.isPending} data-testid="input-combined-group-title" /></FormControl><FormMessage /></FormItem>} />
          {(stale || error) && <p className="form-error" role="alert" data-testid="error-combine-drive-groups">{stale ? 'These suggestions changed. Close this form and select the current suggestions again.' : error}</p>}
          <div className="modal-actions"><button type="button" className="btn btn-quiet" disabled={mutation.isPending} onClick={() => setOpen(false)} data-testid="button-cancel-combine">Cancel</button>
            <button type="submit" className="btn btn-copper" disabled={blocked || stale || mutation.isPending} data-testid="button-save-combined-group">{mutation.isPending ? <LoaderCircle size={15} className="spin" /> : <FolderPlus size={15} />} {mutation.isPending ? 'Saving…' : 'Save group'}</button></div>
        </form></Form>
      </DialogContent>
    </Dialog>
  </>;
}
