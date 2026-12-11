import { createHmac, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db";
import { errorResponse, validationError } from "../../middleware/errors";

const payloadSchema = z.object({
  eventId: z.string().trim().min(1).max(191),
  type: z.string().trim().min(1).max(191),
  data: z.record(z.string(), z.unknown()),
}).strict();
const maxTimestampAgeSeconds = 300;

export function createWebhookRouter() {
  const router = Router();
  router.post("/test-provider", async (req, res) => {
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret) {
      errorResponse(res, 500, "WEBHOOK_NOT_CONFIGURED", "Webhook secret is not configured");
      return;
    }

    const timestamp = req.header("x-webhook-timestamp");
    const signature = req.header("x-webhook-signature");
    const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody;
    if (!timestamp || !/^[0-9]{1,12}$/.test(timestamp) || !signature || !/^[a-f0-9]{64}$/i.test(signature) || !rawBody) {
      errorResponse(res, 401, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature is invalid");
      return;
    }

    const timestampSeconds = Number(timestamp);
    if (!Number.isSafeInteger(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > maxTimestampAgeSeconds) {
      errorResponse(res, 401, "STALE_WEBHOOK_TIMESTAMP", "Webhook timestamp is outside the allowed window");
      return;
    }

    const expected = createHmac("sha256", secret).update(timestamp).update(rawBody).digest();
    const supplied = Buffer.from(signature, "hex");
    if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
      errorResponse(res, 401, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature is invalid");
      return;
    }

    const parsed = payloadSchema.safeParse(req.body);
    if (!parsed.success) {
      validationError(res, parsed.error);
      return;
    }

    try {
      await prisma.providerWebhookEvent.create({
        data: { eventId: parsed.data.eventId, type: parsed.data.type, payload: parsed.data as Prisma.InputJsonValue },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        res.status(200).json({ received: true, duplicate: true });
        return;
      }
      throw error;
    }
    res.status(200).json({ received: true, duplicate: false });
  });
  return router;
}
