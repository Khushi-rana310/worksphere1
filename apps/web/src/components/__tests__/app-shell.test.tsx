import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { setAccessToken } from "@/lib/api";

const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/owner/projects" }));
vi.mock("@/components/nav", () => ({ Navigation: () => null }));

function mockSessionRestoreNetwork(status: number) {
  const requests: string[] = [];
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    requests.push(String(input));
    return new Response(JSON.stringify({ error: { message: "Refresh expired" } }), { status });
  });
  return { fetchMock, requests };
}

describe("app shell session network mock", () => {
  beforeEach(() => {
    replace.mockReset();
    vi.restoreAllMocks();
    setAccessToken(null);
  });

  it("ends session loading and redirects when refresh returns 401", async () => {
    const network = mockSessionRestoreNetwork(401);
    render(<AppShell role="owner"><p>Protected project content</p></AppShell>);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("Loading session…")).toBeNull();
    expect(screen.queryByText("Protected project content")).toBeNull();
    expect(network.requests).toHaveLength(1);
    expect(network.requests[0]).toContain("/api/v1/auth/refresh");
    expect(network.fetchMock).toHaveBeenCalledTimes(1);
  });
});
