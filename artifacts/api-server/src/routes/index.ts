import { Router, type IRouter } from "express";
import healthRouter from "./health";
import songsRouter from "./songs";
import driveRouter from "./drive";
import authRouter from "./auth";
import lyricsRouter from "./lyrics";
import releasesRouter from "./releases";
import creativeAssetsRouter from "./creativeAssets";
import { requireAdmin } from "../middlewares/requireAdmin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(requireAdmin);
router.use(songsRouter);
router.use(lyricsRouter);
router.use(releasesRouter);
router.use(creativeAssetsRouter);
router.use(driveRouter);

export default router;
