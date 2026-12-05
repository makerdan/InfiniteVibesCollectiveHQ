import { Router, type IRouter } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { GetAdminStatusResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/auth/status", async (req, res): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in to check admin access." });
    return;
  }

  const allowedEmail = process.env.HQ_ADMIN_EMAIL?.trim().toLowerCase();
  if (!allowedEmail) {
    res.status(503).json({ error: "The admin account has not been configured." });
    return;
  }

  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryEmail = user.primaryEmailAddress;
    const isAdmin =
      primaryEmail?.verification?.status === "verified" &&
      primaryEmail.emailAddress.trim().toLowerCase() === allowedEmail;
    res.json(GetAdminStatusResponse.parse({ isAdmin }));
  } catch (error) {
    req.log.error({ err: error, userId }, "Could not check HQ admin access");
    res.status(503).json({ error: "Admin access could not be verified." });
  }
});

export default router;
