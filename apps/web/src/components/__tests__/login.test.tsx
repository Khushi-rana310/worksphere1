import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";
import { setAccessToken } from "@/lib/api";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const credentials = {
  email: "owner@example.com",
  password: "password",
  organizationId: "00000000-0000-4000-8000-000000000001",
};

function mockLoginNetwork(respond: (url: string, init?: RequestInit) => Promise<Response>) {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    return respond(url, init);
  });
  return { fetchMock, requests };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

async function fillLoginForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Email"), credentials.email);
  await user.type(screen.getByLabelText("Password"), credentials.password);
  await user.type(screen.getByLabelText("Organization ID"), credentials.organizationId);
}

describe("login form network mock", () => {
  beforeEach(() => {
    replace.mockReset();
    vi.restoreAllMocks();
    setAccessToken(null);
  });

  it("shows validation errors", async () => {
    const user = userEvent.setup();
    render(<LoginPage />);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter a valid email")).toBeTruthy();
    expect(screen.getByText("Organization ID must be a UUID")).toBeTruthy();
  });

  it("redirects a successful owner login by role", async () => {
    vi.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/login")) return jsonResponse({ accessToken: "memory-token" });
      return jsonResponse({ user: { id: "u", email: "owner@example.com", isPlatformAdmin: false }, orgId: "org", role: "OWNER" });
    });
    const user = userEvent.setup();
    render(<LoginPage />);
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.type(screen.getByLabelText("Password"), "password");
    await user.type(screen.getByLabelText("Organization ID"), "00000000-0000-4000-8000-000000000001");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/owner/projects"));
  });

  it("shows a generic 401 login error without refreshing or redirecting", async () => {
    const network = mockLoginNetwork(async () => jsonResponse({ error: { message: "Invalid email, password, or organization", requestId: "login-401" } }, 401));
    const user = userEvent.setup();
    render(<LoginPage />);
    await fillLoginForm(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Invalid email, password, or organization");
    expect(screen.getByRole("alert").textContent).toContain("login-401");
    expect(network.requests).toHaveLength(1);
    expect(network.requests[0].url).toContain("/auth/login");
    expect(replace).not.toHaveBeenCalled();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe(credentials.email);
    expect((screen.getByLabelText("Organization ID") as HTMLInputElement).value).toBe(credentials.organizationId);
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("");
  });

  it("shows the API message for a 429 without refreshing or redirecting", async () => {
    const network = mockLoginNetwork(async () => jsonResponse({ error: { message: "Too many login attempts", requestId: "login-429" } }, 429));
    const user = userEvent.setup();
    render(<LoginPage />);
    await fillLoginForm(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Too many login attempts");
    expect(screen.getByRole("alert").textContent).toContain("login-429");
    expect(network.requests).toHaveLength(1);
    expect(network.requests[0].url).toContain("/auth/login");
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows a generic error after a login network failure without redirecting", async () => {
    const network = mockLoginNetwork(async () => { throw new TypeError("Failed to fetch"); });
    const user = userEvent.setup();
    render(<LoginPage />);
    await fillLoginForm(user);
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Unable to sign in. Please try again.");
    expect(network.requests).toHaveLength(1);
    expect(replace).not.toHaveBeenCalled();
  });
});
