import { Router, type IRouter } from "express";
import healthRouter from "./health";
import songsRouter from "./songs";
import driveRouter from "./drive";
import driveAudioRouter from "./driveAudio";
import authRouter from "./auth";
import lyricsRouter from "./lyrics";
import releasesRouter from "./releases";
import creativeAssetsRouter from "./creativeAssets";
import websiteAdminRouter from "./websiteAdmin";
import websitePublicRouter from "./websitePublic";
import { requireAdmin } from "../middlewares/requireAdmin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(websitePublicRouter);
// Audio has the same admin gate inside its router (including range and HEAD requests).
router.use(driveAudioRouter);
router.use(requireAdmin);
router.use(websiteAdminRouter);
router.use(songsRouter);
router.use(lyricsRouter);
router.use(releasesRouter);
router.use(creativeAssetsRouter);
router.use(driveRouter);

export default router;
