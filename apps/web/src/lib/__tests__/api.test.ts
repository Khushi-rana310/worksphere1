import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, restoreSession, setAccessToken, type Session } from "@/lib/api";

type MockRequest = { url: string; init?: RequestInit };

function mockAuthNetwork(respond: (request: MockRequest) => Promise<Response>) {
  const requests: MockRequest[] = [];
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = { url: String(input), init };
    requests.push(request);
    return respond(request);
  });
  return { fetchMock, requests };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

const session: Session = {
  user: { id: "user-1", email: "owner@example.com", isPlatformAdmin: false },
  orgId: "org-1",
  role: "OWNER",
};

describe("API auth network mock", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setAccessToken(null);
  });

  it("shares one refresh request between simultaneous session restores", async () => {
    const network = mockAuthNetwork(async ({ url }) => {
      if (url.endsWith("/api/v1/auth/refresh")) return jsonResponse({ accessToken: "fresh-token" });
      if (url.endsWith("/api/v1/me")) return jsonResponse(session);
      throw new Error(`Unexpected request: ${url}`);
    });

    const results = await Promise.all([restoreSession(), restoreSession()]);

    expect(results).toEqual([session, session]);
    expect(network.requests.filter(({ url }) => url.endsWith("/api/v1/auth/refresh")).length).toBe(1);
    expect(network.fetchMock).toHaveBeenCalledTimes(3);
  });

  it("preserves refresh and retry for ordinary data requests after a 401", async () => {
    let projectRequests = 0;
    const network = mockAuthNetwork(async ({ url }) => {
      if (url.endsWith("/api/v1/projects")) {
        projectRequests += 1;
        if (projectRequests === 1) return jsonResponse({ error: { message: "Expired token" } }, 401);
        return jsonResponse({ data: [{ id: "project-1" }] });
      }
      if (url.endsWith("/api/v1/auth/refresh")) return jsonResponse({ accessToken: "fresh-token" });
      throw new Error(`Unexpected request: ${url}`);
    });
    setAccessToken("expired-token");

    const response = await apiFetch<{ data: Array<{ id: string }> }>("/api/v1/projects");

    expect(response.data).toEqual([{ id: "project-1" }]);
    expect(network.requests.map(({ url }) => new URL(url).pathname)).toEqual([
      "/api/v1/projects",
      "/api/v1/auth/refresh",
      "/api/v1/projects",
    ]);
    expect(new Headers(network.requests[2].init?.headers).get("Authorization")).toBe("Bearer fresh-token");
    expect(network.fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not refresh or redirect when the refresh endpoint returns 401", async () => {
    const network = mockAuthNetwork(async () => jsonResponse({ error: { message: "Refresh expired" } }, 401));

    await expect(apiFetch("/api/v1/auth/refresh")).rejects.toMatchObject({ status: 401 });

    expect(network.fetchMock).toHaveBeenCalledTimes(1);
  });
});
