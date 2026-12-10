import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TaskForm } from "@/components/task-form";
import type { Task } from "@/lib/api";

const task = {
  id: "task-1",
  projectId: "project-1",
  title: "Original",
  description: "old",
  status: "TODO" as const,
  assigneeId: null,
  dueDate: null,
  version: 1,
};

type NetworkResponse = { status: number; body: unknown };

function mockTaskPatchNetwork(responses: NetworkResponse[]) {
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    const response = responses[requests.length - 1];
    return new Response(JSON.stringify(response.body), { status: response.status });
  });
  return { fetchMock, requests };
}

function conflictResponse(currentTask: Task): NetworkResponse {
  return {
    status: 409,
    body: { error: { message: "Conflict", requestId: "req-1", details: { currentTask } } },
  };
}

describe("task form network mock", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("submits successfully", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(new Response(JSON.stringify({ data: { ...task, title: "Saved", version: 2 } }), { status: 200 }));
    const user = userEvent.setup();
    render(<TaskForm task={task} onSaved={vi.fn()} />);
    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "Saved");
    await user.click(screen.getByRole("button", { name: "Save task" }));
    expect(await screen.findByDisplayValue("Saved")).toBeTruthy();
  });

  it("keeps edits on conflict and reloads latest", async () => {
    const latest = { ...task, title: "Server title", version: 2 };
    vi.spyOn(global, "fetch").mockResolvedValue(new Response(JSON.stringify({ error: { message: "Conflict", requestId: "req-1", details: { currentTask: latest } } }), { status: 409 }));
    const user = userEvent.setup();
    render(<TaskForm task={task} onSaved={vi.fn()} />);
    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "My unsaved edit");
    await user.click(screen.getByRole("button", { name: "Save task" }));
    expect(await screen.findByText("Someone else changed this task")).toBeTruthy();
    expect(screen.getByDisplayValue("My unsaved edit")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Reload latest" }));
    expect(screen.getByDisplayValue("Server title")).toBeTruthy();
  });

  it("reload latest uses the current version on the next save", async () => {
    const latest = { ...task, title: "Server title", version: 2 };
    const network = mockTaskPatchNetwork([
      conflictResponse(latest),
      { status: 200, body: { data: { ...latest, title: "Saved after reload", version: 3 } } },
    ]);
    const user = userEvent.setup();
    render(<TaskForm task={task} onSaved={vi.fn()} />);

    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "My first edit");
    await user.click(screen.getByRole("button", { name: "Save task" }));
    expect(await screen.findByText("Someone else changed this task")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Reload latest" }));
    expect(screen.getByDisplayValue("Server title")).toBeTruthy();
    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "Saved after reload");
    await user.click(screen.getByRole("button", { name: "Save task" }));

    expect(network.requests[1].body).toMatchObject({ title: "Saved after reload", version: 2 });
    expect(screen.queryByText("Someone else changed this task")).toBeNull();
    expect(network.fetchMock).toHaveBeenCalledTimes(2);
  });

  it("overwrite with my changes sends the user's values with the current version", async () => {
    const latest = { ...task, title: "Server title", version: 2 };
    const network = mockTaskPatchNetwork([
      conflictResponse(latest),
      { status: 200, body: { data: { ...latest, title: "My overwrite", version: 3 } } },
    ]);
    const user = userEvent.setup();
    render(<TaskForm task={task} onSaved={vi.fn()} />);

    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "My overwrite");
    await user.click(screen.getByRole("button", { name: "Save task" }));
    expect(await screen.findByText("Someone else changed this task")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Overwrite with my changes" }));

    expect(network.requests[1].body).toMatchObject({ title: "My overwrite", version: 2 });
    expect(screen.queryByText("Someone else changed this task")).toBeNull();
    expect(network.fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows a second conflict with the newest server values", async () => {
    const latest = { ...task, title: "Server title v2", version: 2 };
    const newest = { ...task, title: "Server title v3", status: "DONE" as const, version: 3 };
    const network = mockTaskPatchNetwork([conflictResponse(latest), conflictResponse(newest)]);
    const user = userEvent.setup();
    render(<TaskForm task={task} onSaved={vi.fn()} />);

    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "My overwrite");
    await user.click(screen.getByRole("button", { name: "Save task" }));
    expect(await screen.findByText("Someone else changed this task")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Overwrite with my changes" }));

    expect(network.requests[1].body).toMatchObject({ title: "My overwrite", version: 2 });
    expect(await screen.findByText("Server title v3")).toBeTruthy();
    expect(screen.getByText("DONE")).toBeTruthy();
  });
});
