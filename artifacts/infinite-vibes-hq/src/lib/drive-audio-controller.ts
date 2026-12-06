export type ReviewTrack = { id: string; name: string; url: string };
export type PlaybackState = {
  track: ReviewTrack | null; playing: boolean; loading: boolean; error: string;
};
export const emptyPlaybackState: PlaybackState = { track: null, playing: false, loading: false, error: '' };
type Media = Pick<HTMLAudioElement,
  'src' | 'paused' | 'play' | 'pause' | 'load' | 'removeAttribute' | 'addEventListener' | 'removeEventListener'>;

/** Owns exactly one media element and releases its network source on cleanup. */
export class DriveAudioController {
  private state: PlaybackState = { ...emptyPlaybackState };
  private request = 0;
  private disposed = false;
  private listeners: Array<[string, EventListener]> = [];
  private audio: Media;
  private notify: (state: PlaybackState) => void;

  constructor(audio: Media, notify: (state: PlaybackState) => void) {
    this.audio = audio;
    this.notify = notify;
    this.listen('playing', () => this.update({ playing: true, loading: false, error: '' }));
    this.listen('pause', () => this.update({ playing: false, loading: false }));
    this.listen('ended', () => this.update({ playing: false, loading: false }));
    this.listen('waiting', () => this.update({ loading: true }));
    this.listen('error', () => this.fail());
  }

  private listen(event: string, handler: () => void) {
    const listener: EventListener = () => { if (this.state.track && !this.disposed) handler(); };
    this.audio.addEventListener(event, listener);
    this.listeners.push([event, listener]);
  }

  private update(patch: Partial<PlaybackState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.notify(this.state);
  }

  private release() {
    this.request++;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  private fail() {
    this.release();
    this.update({ playing: false, loading: false,
      error: 'Could not play this track. Drive access, the connection, or this audio format may be unavailable. Try again or open its Drive folder.' });
  }

  play(track: ReviewTrack, retry = false) {
    if (this.disposed) return;
    const sameTrack = this.state.track?.id === track.id;
    if (sameTrack && !retry && !this.audio.paused) {
      this.request++;
      this.audio.pause();
      return;
    }
    if (!sameTrack || retry || this.state.error) {
      this.release();
      this.audio.src = track.url;
    }
    this.update({ track, error: '', loading: true, playing: false });
    const request = ++this.request;
    try {
      void this.audio.play().catch(() => {
        if (!this.disposed && request === this.request) this.fail();
      });
    } catch {
      if (request === this.request) this.fail();
    }
  }

  stop() {
    this.release();
    this.update({ ...emptyPlaybackState });
  }

  dispose() {
    this.disposed = true;
    for (const [event, listener] of this.listeners) this.audio.removeEventListener(event, listener);
    this.listeners = [];
    this.release();
  }
}
