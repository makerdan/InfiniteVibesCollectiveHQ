import assert from 'node:assert/strict';
import test from 'node:test';
import { DriveAudioController } from '../src/lib/drive-audio-controller.ts';

class FakeAudio extends EventTarget {
  src = '';
  paused = true;
  loads = 0;
  pauseCalls = 0;
  nextPlay;
  play() {
    this.paused = false;
    if (this.nextPlay) return this.nextPlay;
    this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  }
  pause() { this.pauseCalls++; this.paused = true; this.dispatchEvent(new Event('pause')); }
  removeAttribute(name) { if (name === 'src') this.src = ''; }
  load() { this.loads++; }
}
const first = { id: 'a', name: 'A.wav', url: '/api/drive/assets/a/audio' };
const second = { id: 'b', name: 'B.wav', url: '/api/drive/assets/b/audio' };

test('one media element switches tracks and releases the previous source', () => {
  const audio = new FakeAudio();
  let state;
  const controller = new DriveAudioController(audio, (next) => { state = next; });
  controller.play(first);
  assert.equal(audio.src, first.url);
  assert.equal(state.playing, true);
  const before = audio.pauseCalls;
  controller.play(second);
  assert.ok(audio.pauseCalls > before);
  assert.equal(audio.src, second.url);
  assert.equal(state.track.id, 'b');
  controller.play(second);
  assert.equal(audio.paused, true);
  controller.play(second);
  assert.equal(audio.paused, false);
  controller.dispose();
});

test('playback errors are visible and retry reloads the same original', async () => {
  const audio = new FakeAudio();
  let state;
  const controller = new DriveAudioController(audio, (next) => { state = next; });
  audio.nextPlay = Promise.reject(new Error('Unsupported format'));
  controller.play(first);
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(state.error, /Could not play/);
  assert.equal(audio.src, '');
  assert.equal(audio.paused, true);
  audio.nextPlay = undefined;
  controller.play(first, true);
  assert.equal(state.error, '');
  assert.equal(state.playing, true);
  controller.dispose();
});

test('old play failures cannot interrupt a newly selected track', async () => {
  const audio = new FakeAudio();
  let rejectOld;
  audio.nextPlay = new Promise((_resolve, reject) => { rejectOld = reject; });
  let state;
  const controller = new DriveAudioController(audio, (next) => { state = next; });
  controller.play(first);
  audio.nextPlay = undefined;
  controller.play(second);
  rejectOld(new Error('Previous playback aborted'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(state.track.id, 'b');
  assert.equal(state.error, '');
  assert.equal(audio.src, second.url);
  controller.dispose();
});

test('close and unmount clear the stream and detach event listeners', () => {
  const audio = new FakeAudio();
  let calls = 0;
  let state;
  const controller = new DriveAudioController(audio, (next) => { calls++; state = next; });
  controller.play(first);
  controller.stop();
  assert.equal(state.track, null);
  assert.equal(audio.src, '');
  assert.equal(audio.paused, true);
  controller.play(second);
  controller.dispose();
  const afterDispose = calls;
  audio.dispatchEvent(new Event('error'));
  controller.play(first);
  assert.equal(calls, afterDispose);
  assert.equal(audio.src, '');
  assert.equal(audio.paused, true);
});
