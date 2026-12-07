import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app";

describe("API health", () => {
  it("returns a healthy status", async () => {
    const response = await request(createApp()).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("returns a request ID for unknown routes", async () => {
    const response = await request(createApp()).get("/unknown");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    expect(response.body.error.requestId).toEqual(expect.any(String));
  });
});
