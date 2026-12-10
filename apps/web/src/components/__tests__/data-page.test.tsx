import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectDetailPage } from "@/components/data-page";
import { setAccessToken } from "@/lib/api";

function mockProject404Network() {
  const requests: Array<{ url: string; status: number }> = [];
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    const isProjectRequest = url.endsWith("/api/v1/projects/foreign-project");
    const status = isProjectRequest ? 404 : 200;
    requests.push({ url, status });
    if (isProjectRequest) return new Response(JSON.stringify({ error: { message: "Not found" } }), { status });
    return new Response(JSON.stringify({ data: [] }), { status });
  });
  return { fetchMock, requests };
}

describe("project page network mock", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setAccessToken(null);
  });

  it("renders the project error alert after a 404", async () => {
    const network = mockProject404Network();
    render(<ProjectDetailPage projectId="foreign-project" />);

    expect((await screen.findByRole("alert")).textContent).toContain("Unable to load this project");
    expect(network.requests).toContainEqual(expect.objectContaining({ url: expect.stringContaining("/api/v1/projects/foreign-project"), status: 404 }));
    expect(network.fetchMock).toHaveBeenCalledTimes(2);
  });
});
