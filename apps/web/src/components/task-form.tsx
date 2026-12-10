"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiFetch, type ApiError, type Task } from "@/lib/api";
import { useState } from "react";

const schema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string(),
  status: z.enum(["TODO", "IN_PROGRESS", "DONE"]),
  assigneeId: z.string(),
  dueDate: z.string(),
});
type Values = z.infer<typeof schema>;

function values(task: Task): Values {
  return {
    title: task.title,
    description: task.description ?? "",
    status: task.status,
    assigneeId: task.assigneeId ?? "",
    dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "",
  };
}

export function TaskForm({ task, onSaved }: { task: Task; onSaved: (task: Task) => void }) {
  const [currentTask, setCurrentTask] = useState(task);
  const form = useForm<Values>({ resolver: zodResolver(schema), values: values(currentTask) });
  const [conflict, setConflict] = useState<Task | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (formValues: Values, version = currentTask.version) => {
    setError(null);
    try {
      const result = await apiFetch<{ data: Task }>(`/api/v1/tasks/${currentTask.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...formValues,
          description: formValues.description || null,
          assigneeId: formValues.assigneeId || null,
          dueDate: formValues.dueDate ? new Date(`${formValues.dueDate}T00:00:00.000Z`).toISOString() : null,
          version,
        }),
      });
      setConflict(null);
      setCurrentTask(result.data);
      onSaved(result.data);
      form.reset(values(result.data));
    } catch (caught) {
      const apiError = caught as ApiError;
      if (apiError.status === 409 && apiError.details?.currentTask) setConflict(apiError.details.currentTask);
      else setError(`${apiError.message}${apiError.requestId ? ` (Request ID: ${apiError.requestId})` : ""}`);
    }
  };

  return (
    <form className="space-y-4 rounded border bg-slate-50 p-5" onSubmit={form.handleSubmit((formValues) => submit(formValues))}>
      <h2 className="text-xl font-semibold">Edit task</h2>
      {error && <p role="alert">{error}</p>}
      {conflict && (
        <div role="alert" className="space-y-3 rounded border-2 border-amber-600 bg-amber-50 p-4">
          <strong>Someone else changed this task</strong>
          <p>Latest values are shown beside your unsaved edits.</p>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <h3 className="font-semibold">Your edits</h3>
              <p>{form.getValues("title")}</p>
              <p>{form.getValues("status")}</p>
            </div>
            <div>
              <h3 className="font-semibold">Latest values</h3>
              <p>{conflict.title}</p>
              <p>{conflict.status}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCurrentTask(conflict);
              form.reset(values(conflict));
              onSaved(conflict);
              setConflict(null);
            }}
          >
            Reload latest
          </button>
          <button type="button" onClick={() => submit(form.getValues(), conflict.version)}>
            Overwrite with my changes
          </button>
        </div>
      )}
      <label className="block">
        Title
        <input {...form.register("title")} className="block w-full rounded border p-2" />
        {form.formState.errors.title && <span role="alert">{form.formState.errors.title.message}</span>}
      </label>
      <label className="block">
        Description
        <textarea {...form.register("description")} className="block w-full rounded border p-2" />
      </label>
      <label className="block">
        Status
        <select {...form.register("status")} className="block rounded border p-2">
          <option value="TODO">To do</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="DONE">Done</option>
        </select>
      </label>
      <label className="block">
        Assignee ID (optional)
        <input {...form.register("assigneeId")} className="block w-full rounded border p-2" />
      </label>
      <label className="block">
        Due date
        <input type="date" {...form.register("dueDate")} className="block w-full rounded border p-2" />
      </label>
      <button type="submit" disabled={form.formState.isSubmitting}>Save task</button>
    </form>
  );
}
