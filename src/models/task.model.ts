import { randomUUID } from "node:crypto";

import {
  PRIORITY_LEVELS,
  TASK_STATUSES,
  type CreateTaskRequest,
  type PriorityLevel,
  type Task,
  type TaskStatus,
  type UpdateTaskStatusRequest,
  type ValidationResult,
} from "../types/api";

/* ------------------------------------------------------------------ */
/* Type guards                                                         */
/* ------------------------------------------------------------------ */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return (
    typeof value === "string" &&
    (TASK_STATUSES as readonly string[]).includes(value)
  );
}

export function isPriorityLevel(value: unknown): value is PriorityLevel {
  return (
    typeof value === "string" &&
    (PRIORITY_LEVELS as readonly string[]).includes(value)
  );
}

export function isCreateTaskRequest(
  value: unknown,
): value is CreateTaskRequest {
  if (!isRecord(value)) {
    return false;
  }

  if (!isNonEmptyString(value.title)) {
    return false;
  }

  if (value.description !== undefined && typeof value.description !== "string") {
    return false;
  }

  if (value.priority !== undefined && !isPriorityLevel(value.priority)) {
    return false;
  }

  return true;
}

export function isUpdateTaskStatusRequest(
  value: unknown,
): value is UpdateTaskStatusRequest {
  if (!isRecord(value)) {
    return false;
  }

  return isNonEmptyString(value.id) && isTaskStatus(value.status);
}

/* ------------------------------------------------------------------ */
/* Runtime parsers for untrusted input                                 */
/* ------------------------------------------------------------------ */

export function parseCreateTaskRequest(
  value: unknown,
): ValidationResult<CreateTaskRequest> {
  if (!isRecord(value)) {
    return { ok: false, errors: ["Request body must be a JSON object."] };
  }

  const { title, description, priority } = value;
  const errors: string[] = [];

  if (!isNonEmptyString(title)) {
    errors.push("`title` must be a non-empty string.");
  }

  if (description !== undefined && typeof description !== "string") {
    errors.push("`description` must be a string when provided.");
  }

  if (priority !== undefined && !isPriorityLevel(priority)) {
    errors.push(`\`priority\` must be one of: ${PRIORITY_LEVELS.join(", ")}.`);
  }

  if (!isNonEmptyString(title) || errors.length > 0) {
    return { ok: false, errors };
  }

  const request: CreateTaskRequest = {
    title,
    ...(typeof description === "string" ? { description } : {}),
    ...(isPriorityLevel(priority) ? { priority } : {}),
  };

  return { ok: true, value: request };
}

export function parseUpdateTaskStatusRequest(
  id: unknown,
  body: unknown,
): ValidationResult<UpdateTaskStatusRequest> {
  const errors: string[] = [];

  if (!isNonEmptyString(id)) {
    errors.push("`id` route parameter must be a non-empty string.");
  }

  const statusValue = isRecord(body) ? body.status : undefined;

  if (!isTaskStatus(statusValue)) {
    errors.push(`\`status\` must be one of: ${TASK_STATUSES.join(", ")}.`);
  }

  if (
    !isNonEmptyString(id) ||
    !isTaskStatus(statusValue) ||
    errors.length > 0
  ) {
    return { ok: false, errors };
  }

  return { ok: true, value: { id, status: statusValue } };
}

/* ------------------------------------------------------------------ */
/* In-memory data model                                                */
/* ------------------------------------------------------------------ */

export class TaskModel {
  private readonly tasks: Map<string, Task> = new Map<string, Task>();

  create(input: CreateTaskRequest): Task {
    const now = new Date();
    const description = input.description?.trim();

    const task: Task = {
      id: randomUUID(),
      title: input.title.trim(),
      ...(description !== undefined && description.length > 0
        ? { description }
        : {}),
      status: "todo",
      priority: input.priority ?? "medium",
      createdAt: now,
      updatedAt: now,
    };

    this.tasks.set(task.id, task);

    return { ...task };
  }

  findAll(): Task[] {
    return [...this.tasks.values()]
      .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
      .map((task) => ({ ...task }));
  }

  findById(id: string): Task | undefined {
    const task = this.tasks.get(id);

    if (task === undefined) {
      return undefined;
    }

    return { ...task };
  }

  updateStatus(input: UpdateTaskStatusRequest): Task | undefined {
    const existing = this.tasks.get(input.id);

    if (existing === undefined) {
      return undefined;
    }

    const updated: Task = {
      ...existing,
      status: input.status,
      updatedAt: new Date(),
    };

    this.tasks.set(updated.id, updated);

    return { ...updated };
  }
}
