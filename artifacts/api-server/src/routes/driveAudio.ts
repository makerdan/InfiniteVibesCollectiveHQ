import { Router, type IRouter, type RequestHandler } from "express";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { db, driveAssetsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { StreamDriveAudioParams } from "@workspace/api-zod";
import { requireAdmin } from "../middlewares/requireAdmin";
import { DriveRequestError } from "../lib/googleDrive";
import { parseAudioRange, validateDriveAudio, type IndexedAudio } from "../lib/driveAudio";

type Dependencies = {
  authorize: RequestHandler;
  findAsset: (id: string) => Promise<IndexedAudio | undefined>;
  validateFile: typeof validateDriveAudio;
  fetchAudio: (id: string, range: string | undefined, signal: AbortSignal) => Promise<Response>;
  timeoutMs: number;
};

const defaults: Dependencies = {
  authorize: requireAdmin,
  findAsset: async (id) => (await db.select().from(driveAssetsTable)
    .where(eq(driveAssetsTable.driveFileId, id)).limit(1))[0],
  validateFile: validateDriveAudio,
  fetchAudio: (id, range, signal) => new ReplitConnectors().proxy(
    "google-drive", `/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`,
    { method: "GET", headers: range ? { Range: range } : {}, signal },
  ),
  timeoutMs: 15 * 60_000,
};

export function createDriveAudioRouter(overrides: Partial<Dependencies> = {}): IRouter {
  const deps = { ...defaults, ...overrides };
  const router = Router();
  router.get("/drive/assets/:assetId/audio", (_req, res, next) => {
    res.set({ "Cache-Control": "private, no-store", "Vary": "Cookie",
      "X-Content-Type-Options": "nosniff" });
    next();
  }, deps.authorize, async (req, res): Promise<void> => {
    const params = StreamDriveAudioParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "Invalid Drive file identifier." });
      return;
    }
    const controller = new AbortController();
    let timedOut = false;
    let size: number | undefined;
    let upstream: Response | undefined;
    const abort = () => controller.abort();
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, deps.timeoutMs);
    timeout.unref();
    res.once("close", abort);
    req.once("aborted", abort);
    try {
      const asset = await deps.findAsset(params.data.assetId);
      if (!asset) throw new DriveRequestError("Indexed Drive file not found.", 404);
      if (asset.kind !== "audio" || !asset.mimeType.startsWith("audio/")) {
        throw new DriveRequestError("This indexed file is not audio.", 415);
      }
      const file = await deps.validateFile(asset, controller.signal);
      size = file.sizeBytes;
      const range = parseAudioRange(req.headers.range, size);
      const contentLength = range?.length ?? size;
      const headers = {
        "Content-Type": file.mimeType, "Content-Length": String(contentLength),
        "Content-Disposition": "inline", "Accept-Ranges": "bytes",
        ...(range ? { "Content-Range": `bytes ${range.start}-${range.end}/${size}` } : {}),
      };
      if (controller.signal.aborted) throw new Error("Audio request cancelled.");
      // Express also routes HEAD here; do not fetch original bytes for it.
      if (req.method === "HEAD") {
        res.status(range ? 206 : 200).set(headers).end();
        return;
      }
      upstream = await deps.fetchAudio(asset.driveFileId, range?.header, controller.signal);
      if (upstream.status === 404) throw new DriveRequestError("Drive original not found.", 404);
      if (upstream.status === 401 || upstream.status === 403) {
        throw new DriveRequestError("Drive access is unavailable for this original.", 424);
      }
      if (upstream.status === 429) throw new DriveRequestError("Drive is busy. Try again shortly.", 503);
      if (upstream.status !== (range ? 206 : 200) || !upstream.body) {
        throw new DriveRequestError("Drive could not provide the requested audio stream.", 502);
      }
      const expectedRange = range ? `bytes ${range.start}-${range.end}/${size}` : null;
      if ((range && upstream.headers.get("content-range") !== expectedRange) ||
          (upstream.headers.has("content-length") &&
            upstream.headers.get("content-length") !== String(contentLength))) {
        throw new DriveRequestError("Drive returned an inconsistent audio range.", 502);
      }
      res.status(range ? 206 : 200).set(headers);
      await pipeline(
        Readable.fromWeb(upstream.body as ReadableStream<Uint8Array>),
        res, { signal: controller.signal },
      );
    } catch (error) {
      if (res.destroyed || (controller.signal.aborted && !timedOut)) return;
      req.log?.warn({ err: error }, "Drive audio streaming failed");
      if (res.headersSent) { res.destroy(); return; }
      const status = timedOut ? 504 : error instanceof DriveRequestError ? error.status : 502;
      if (status === 416 && size !== undefined) res.set("Content-Range", `bytes */${size}`);
      res.status(status).json({
        error: timedOut ? "Drive audio streaming timed out. Try again."
          : error instanceof DriveRequestError ? error.message : "Could not stream this Drive original.",
      });
    } finally {
      clearTimeout(timeout);
      res.off("close", abort);
      req.off("aborted", abort);
      controller.abort();
      // Release bodies that were rejected before pipeline took ownership.
      if (upstream?.body && !upstream.body.locked) await upstream.body.cancel().catch(() => undefined);
    }
  });
  return router;
}

export default createDriveAudioRouter();
