import { clerkClient, getAuth } from "@clerk/express";
import type { NextFunction, Request, Response } from "express";

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in to access the music headquarters." });
    return;
  }

  const allowedEmail = process.env.HQ_ADMIN_EMAIL?.trim().toLowerCase();
  if (!allowedEmail) {
    res.status(503).json({ error: "The admin account has not been configured." });
    return;
  }

  try {
    const user = await clerkClient.users.getUser(userId);
    const email = user.primaryEmailAddress?.emailAddress.trim().toLowerCase();
    const isVerified = user.primaryEmailAddress?.verification?.status === "verified";
    if (!email || email !== allowedEmail || !isVerified) {
      req.log.warn({ userId }, "Blocked non-admin access");
      res.status(403).json({ error: "This account is not the HQ admin." });
      return;
    }
  } catch (error) {
    req.log.error({ err: error, userId }, "Could not verify HQ admin");
    res.status(503).json({ error: "Admin access could not be verified." });
    return;
  }

  next();
}
