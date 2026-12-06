import { useCallback, useEffect, useRef, useState } from 'react';
import { getStreamDriveAudioUrl, type DriveAsset } from '@workspace/api-client-react';
import { LoaderCircle, X } from 'lucide-react';
import { DriveAudioController, emptyPlaybackState } from '../lib/drive-audio-controller';

export function useDriveReviewAudio(availableFiles: DriveAsset[] | undefined) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const controllerRef = useRef<DriveAudioController | null>(null);
  const [state, setState] = useState(emptyPlaybackState);
  useEffect(() => {
    if (!audioRef.current) return;
    const controller = new DriveAudioController(audioRef.current, setState);
    controllerRef.current = controller;
    const stop = () => controller.stop();
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);
  useEffect(() => {
    if (state.track && availableFiles && !availableFiles.some((file) => file.id === state.track?.id)) {
      controllerRef.current?.stop();
    }
  }, [availableFiles, state.track]);
  const play = useCallback((file: DriveAsset) => {
    // The generated URL targets the shared, authenticated API artifact, not /hq.
    controllerRef.current?.play({
      id: file.id, name: file.name, url: getStreamDriveAudioUrl(encodeURIComponent(file.id)),
    });
  }, []);
  return { state, audioRef, play, stop: () => controllerRef.current?.stop(),
    retry: () => { if (state.track) controllerRef.current?.play(state.track, true); } };
}

export function DriveReviewAudio({ player }: { player: ReturnType<typeof useDriveReviewAudio> }) {
  const { state } = player;
  return <section className="drive-audio-player" hidden={!state.track} aria-label="Track preview" data-testid="drive-audio-player">
    <div className="drive-audio-heading">
      <strong data-testid="text-playing-track">{state.track?.name}</strong>
      <button type="button" className="icon-button" onClick={player.stop} aria-label="Stop and close audio player" data-testid="button-close-drive-audio"><X size={18} /></button>
    </div>
    <audio ref={player.audioRef} controls preload="none" aria-label={state.track ? `Audio preview: ${state.track.name}` : 'Audio preview'} data-testid="audio-drive-preview" />
    {state.loading && <p role="status" className="drive-audio-status"><LoaderCircle size={14} className="spin" /> Loading audio…</p>}
    {state.error && <div role="alert" className="drive-audio-error" data-testid="error-drive-audio"><p>{state.error}</p><button type="button" className="text-link" onClick={player.retry} data-testid="button-retry-drive-audio">Try playback again</button></div>}
  </section>;
}
