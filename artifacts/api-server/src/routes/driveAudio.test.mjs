import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { once } from 'node:events';
import express from 'express';
import { clerkClient } from '@clerk/express';
import { pool } from '@workspace/db';
import { createDriveAudioRouter } from './driveAudio.ts';
import { DriveRequestError } from '../lib/googleDrive.ts';

test('protected Drive streaming, byte ranges, errors and cancellation', async (t) => {
  const previousEmail = process.env.HQ_ADMIN_EMAIL;
  process.env.HQ_ADMIN_EMAIL = 'owner@example.invalid';
  const userMock = mock.method(clerkClient.users, 'getUser', async (id) => ({
    primaryEmailAddress: {
      emailAddress: id === 'admin' ? 'owner@example.invalid' : 'other@example.invalid',
      verification: { status: id === 'unverified' ? 'unverified' : 'verified' },
    },
  }));
  const bytes = new Uint8Array([82, 73, 70, 70, 0, 1, 2, 3, 4, 5]);
  let metadataCalls = 0;
  let fetchCalls = 0;
  let lastRange;
  let streamWasAborted = false;
  let streamBodyCancelled = false;
  const app = express();
  // Synthetic identities exist only in this isolated test app. Real middleware
  // is still used by the router, including verified-email admin authorization.
  app.use((req, _res, next) => {
    req.auth = Object.assign(() => ({
      userId: req.headers['x-test-user'] || null,
      tokenType: 'session_token',
    }), { [Symbol.for('@clerk/express.auth')]: true });
    req.log = { warn() {}, error() {} };
    next();
  });
  app.use('/api', createDriveAudioRouter({
    timeoutMs: 150,
    findAsset: async (id) => {
      metadataCalls++;
      return id === 'missing' ? undefined : {
        driveFileId: id, rootFolderId: 'approved',
        kind: id === 'image' ? 'image' : 'audio',
        mimeType: id === 'image' ? 'image/png' : 'audio/wav',
      };
    },
    validateFile: async (asset) => {
      if (asset.driveFileId === 'moved') throw new DriveRequestError('Outside approved source', 403);
      return { mimeType: 'audio/wav', sizeBytes: bytes.length };
    },
    fetchAudio: async (id, range, signal) => {
      fetchCalls++;
      lastRange = range;
      if (id === 'denied') return new Response('{}', { status: 403 });
      if (id === 'gone') return new Response('{}', { status: 404 });
      if (id === 'busy') return new Response('{}', { status: 429 });
      if (id === 'timeout') return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true });
      });
      if (id === 'slow') {
        signal.addEventListener('abort', () => { streamWasAborted = true; }, { once: true });
        return new Response(new ReadableStream({
          start(controller) { controller.enqueue(bytes.slice(0, 2)); },
          cancel() { streamBodyCancelled = true; },
        }), { status: 200, headers: { 'content-length': '10' } });
      }
      if (id === 'ignored-range') return new Response(bytes, { status: 200 });
      if (range) {
        const [start, end] = range.slice(6).split('-').map(Number);
        return new Response(bytes.slice(start, end + 1), { status: 206, headers: {
          'content-range': id === 'wrong-range' ? 'bytes 0-1/10' : `bytes ${start}-${end}/10`,
          'content-length': String(end - start + 1),
        } });
      }
      return new Response(bytes, { status: 200, headers: { 'content-length': '10' } });
    },
  }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/drive/assets`;
  const request = (id = 'track', headers = {}, options = {}) => fetch(`${base}/${id}/audio`, {
    ...options, headers: { 'x-test-user': 'admin', ...headers },
  });
  try {
    await t.test('actual admin middleware denies signed-out and other accounts before file access', async () => {
      for (const [user, status] of [['', 401], ['other', 403], ['unverified', 403]]) {
        const response = await request('track', { 'x-test-user': user, Range: 'bytes=0-2' });
        assert.equal(response.status, status);
        assert.equal(response.headers.get('cache-control'), 'private, no-store');
      }
      assert.equal(metadataCalls, 0);
      assert.equal(fetchCalls, 0);
    });
    await t.test('whole-file streaming is private and byte exact', async () => {
      const response = await request();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.get('content-type'), 'audio/wav');
      assert.equal(response.headers.get('content-length'), '10');
      assert.equal(response.headers.get('accept-ranges'), 'bytes');
      assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
    });
    await t.test('bounded, open-ended and suffix seeks have correct bytes and headers', async () => {
      for (const [range, expectedRange, start, end] of [
        ['bytes=2-4', 'bytes=2-4', 2, 4],
        ['bytes=7-', 'bytes=7-9', 7, 9],
        ['bytes=-3', 'bytes=7-9', 7, 9],
        ['bytes=7-999', 'bytes=7-9', 7, 9],
      ]) {
        const response = await request('track', { Range: range });
        assert.equal(response.status, 206);
        assert.equal(lastRange, expectedRange);
        assert.equal(response.headers.get('content-range'), `bytes ${start}-${end}/10`);
        assert.equal(response.headers.get('content-length'), String(end - start + 1));
        assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes.slice(start, end + 1));
      }
    });
    await t.test('invalid/multipart/unsatisfiable ranges are rejected before media access', async () => {
      const before = fetchCalls;
      for (const range of ['bytes=10-', 'bytes=4-2', 'bytes=-0', 'bytes=0-1,3-4', 'items=0-1', 'bytes=-']) {
        const response = await request('track', { Range: range });
        assert.equal(response.status, 416);
        assert.equal(response.headers.get('content-range'), 'bytes */10');
      }
      assert.equal(fetchCalls, before);
    });
    await t.test('HEAD provides metadata without fetching audio bytes', async () => {
      const before = fetchCalls;
      const response = await request('track', { Range: 'bytes=2-4' }, { method: 'HEAD' });
      assert.equal(response.status, 206);
      assert.equal(response.headers.get('content-length'), '3');
      assert.equal((await response.arrayBuffer()).byteLength, 0);
      assert.equal(fetchCalls, before);
    });
    await t.test('unknown, non-audio and moved files cannot be streamed', async () => {
      for (const [id, expected] of [['missing', 404], ['image', 415], ['moved', 403], ['bad.id', 400]]) {
        const before = fetchCalls;
        assert.equal((await request(id)).status, expected);
        assert.equal(fetchCalls, before);
      }
    });
    await t.test('Drive failures and ignored/inconsistent ranges do not masquerade as audio', async () => {
      for (const [id, status, headers] of [
        ['denied', 424, {}], ['gone', 404, {}], ['busy', 503, {}],
        ['ignored-range', 502, { Range: 'bytes=2-4' }],
        ['wrong-range', 502, { Range: 'bytes=2-4' }],
        ['timeout', 504, {}],
      ]) {
        const response = await request(id, headers);
        assert.equal(response.status, status);
        assert.match(response.headers.get('content-type'), /application\/json/);
      }
    });
    await t.test('closing playback cancels the upstream stream', async () => {
      const response = await request('slow');
      const reader = response.body.getReader();
      await reader.read();
      await reader.cancel();
      for (let attempt = 0; attempt < 30 && !streamWasAborted; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.equal(streamWasAborted, true);
      assert.equal(streamBodyCancelled, true);
    });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    userMock.mock.restore();
    if (previousEmail === undefined) delete process.env.HQ_ADMIN_EMAIL;
    else process.env.HQ_ADMIN_EMAIL = previousEmail;
    await pool.end();
  }
});
