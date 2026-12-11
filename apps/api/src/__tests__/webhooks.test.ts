import { createHmac, randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { prisma } from "../db";

const secret = "test-webhook-secret-with-at-least-32-characters";
process.env.WEBHOOK_SECRET = secret;
const app = createApp();

function signedRequest(payload: unknown, timestamp = Math.floor(Date.now() / 1000)) {
  const rawBody = JSON.stringify(payload);
  const timestampText = String(timestamp);
  const signature = createHmac("sha256", secret).update(timestampText).update(rawBody).digest("hex");
  return request(app).post("/api/v1/webhooks/test-provider")
    .set("content-type", "application/json")
    .set("x-webhook-timestamp", timestampText)
    .set("x-webhook-signature", signature)
    .send(rawBody);
}

describe("test-provider webhook", () => {
  const eventIds: string[] = [];
  const event = () => {
    const eventId = randomUUID();
    eventIds.push(eventId);
    return { eventId, type: "sample.created", data: { value: 7 } };
  };

  it("stores a valid signed event", async () => {
    const payload = event();
    const response = await signedRequest(payload);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ received: true, duplicate: false });
    const stored = await prisma.providerWebhookEvent.findUnique({ where: { eventId: payload.eventId } });
    expect(stored?.type).toBe(payload.type);
  });

  it("rejects a bad signature", async () => {
    const payload = event();
    const wrongSignature = "0".repeat(64);
    const rejected = await request(app).post("/api/v1/webhooks/test-provider")
      .set("content-type", "application/json")
      .set("x-webhook-timestamp", String(Math.floor(Date.now() / 1000)))
      .set("x-webhook-signature", wrongSignature)
      .send(JSON.stringify(payload));
    expect(rejected.status).toBe(401);
    expect(rejected.body.error.code).toBe("INVALID_WEBHOOK_SIGNATURE");
  });

  it("rejects an old timestamp", async () => {
    const payload = event();
    const response = await signedRequest(payload, Math.floor(Date.now() / 1000) - 301);
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("STALE_WEBHOOK_TIMESTAMP");
  });

  it("rejects an invalid payload", async () => {
    const response = await signedRequest({ eventId: "", type: "sample.created", data: {} });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("acknowledges duplicate event ids without reprocessing", async () => {
    const payload = event();
    const first = await signedRequest(payload);
    const second = await signedRequest(payload);
    expect(first.status).toBe(200);
    expect(first.body.duplicate).toBe(false);
    expect(second.status).toBe(200);
    expect(second.body).toEqual({ received: true, duplicate: true });
    expect(await prisma.providerWebhookEvent.count({ where: { eventId: payload.eventId } })).toBe(1);
  });

  afterAll(async () => {
    if (eventIds.length) await prisma.providerWebhookEvent.deleteMany({ where: { eventId: { in: eventIds } } });
  });
});
