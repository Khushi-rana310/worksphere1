import { z } from "zod";
import type { OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

const webhookPayload = z.object({
  eventId: z.string().min(1).max(191),
  type: z.string().min(1).max(191),
  data: z.record(z.string(), z.unknown()),
}).strict();

export function registerWebhooks(registry: OpenAPIRegistry) {
  registry.registerPath({
    method: "post",
    path: "/api/v1/webhooks/test-provider",
    tags: ["webhooks"],
    summary: "Receive a signed test-provider event",
    description: "Verifies HMAC-SHA256 over the timestamp immediately followed by the raw request body using WEBHOOK_SECRET. Timestamps must be within five minutes. Events are stored idempotently; no tenant data is modified. Email, attachments, and real provider integrations are not implemented.",
    security: [],
    request: {
      headers: z.object({
        "x-webhook-timestamp": z.string().describe("Unix timestamp in seconds"),
        "x-webhook-signature": z.string().regex(/^[a-f0-9]{64}$/i).describe("Hex HMAC-SHA256 signature"),
      }),
      body: { content: { "application/json": { schema: webhookPayload } } },
    },
    responses: {
      200: { description: "Event stored, or duplicate safely acknowledged", content: { "application/json": { schema: z.object({ received: z.literal(true), duplicate: z.boolean() }) } } },
      400: { description: "Payload validation failed" },
      401: { description: "Signature invalid or timestamp stale" },
      500: { description: "Webhook is not configured" },
    },
  } as never);
}
