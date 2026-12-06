import { useEffect, useMemo, useRef, useState } from 'react';
import { useUser } from '@clerk/react';
import { addPassUndo, passedDriveGroupKeys, saveDriveGroupPass, unexpiredPassUndos, type PassUndo } from '../lib/drive-pass-preference';

export function useDriveGroupPass() {
  const { user } = useUser();
  const [saving, setSaving] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notices, setNotices] = useState<PassUndo[]>([]);
  const lock = useRef(false);
  const owner = useRef(user?.id);
  owner.current = user?.id;
  const undoButtonRef = useRef<HTMLButtonElement>(null);
  const keys = useMemo(() => passedDriveGroupKeys(user?.unsafeMetadata), [user?.unsafeMetadata]);

  useEffect(() => { setNotices([]); setError(''); }, [user?.id]);
  useEffect(() => {
    if (!notices.length || saving) return;
    const timer = window.setTimeout(() => {
      setNotices((current) => unexpiredPassUndos(current, Date.now()));
    }, Math.max(0, Math.min(...notices.map((notice) => notice.expiresAt)) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [notices, saving]);

  const change = async (key: string, title: string, passed: boolean) => {
    if (!user || lock.current) return;
    lock.current = true;
    setSaving(true);
    setSavingKey(key);
    setError('');
    const userId = user.id;
    try {
      await saveDriveGroupPass(user, key, passed);
      if (owner.current !== userId) return;
      setNotices((current) => passed
        ? addPassUndo(current, key, title, Date.now())
        : current.filter((notice) => notice.key !== key));
      if (passed) requestAnimationFrame(() => undoButtonRef.current?.focus());
    } catch {
      if (owner.current !== userId) return;
      setError(passed ? 'Could not pass this group. It has not been hidden. Please try again.' : 'Could not undo the pass. Please try again.');
      // Keep a failed Undo retryable rather than expiring during the save.
      if (!passed) setNotices((current) => addPassUndo(current, key, title, Date.now()));
    } finally {
      lock.current = false;
      setSaving(false);
      setSavingKey(null);
    }
  };
  return { keys, notices, saving, savingKey, error, undoButtonRef,
    pass: (key: string, title: string) => change(key, title, true),
    undo: (key: string, title: string) => change(key, title, false),
  };
}
