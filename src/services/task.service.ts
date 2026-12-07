import { TaskModel } from "../models/task.model";
import type {
  ApiErrorCode,
  CreateTaskRequest,
  Task,
  TaskStatus,
  TaskSummary,
  UpdateTaskStatusRequest,
} from "../types/api";

const ALLOWED_TRANSITIONS: Readonly<Record<TaskStatus, readonly TaskStatus[]>> =
  {
    todo: ["in_progress", "cancelled"],
    in_progress: ["done", "cancelled"],
    done: [],
    cancelled: [],
  };

/** Domain error carrying the API error code the controller should return. */
export class TaskServiceError extends Error {
  readonly code: ApiErrorCode;
  readonly details?: readonly string[];

  constructor(
    code: ApiErrorCode,
    message: string,
    details?: readonly string[],
  ) {
    super(message);
    this.name = "TaskServiceError";
    this.code = code;
    this.details = details;
  }
}

export class TaskService {
  private readonly model: TaskModel;

  constructor(model: TaskModel) {
    this.model = model;
  }

  listTasks(): Task[] {
    return this.model.findAll();
  }

  getTask(id: string): Task {
    const task = this.model.findById(id);

    if (task === undefined) {
      throw new TaskServiceError("NOT_FOUND", `Task "${id}" was not found.`);
    }

    return task;
  }

  createTask(request: CreateTaskRequest): Task {
    const title = request.title.trim();

    if (title.length === 0) {
      throw new TaskServiceError(
        "VALIDATION_ERROR",
        "Task title cannot be blank.",
      );
    }

    const duplicate = this.model
      .findAll()
      .some((task) => task.title.toLowerCase() === title.toLowerCase());

    if (duplicate) {
      throw new TaskServiceError(
        "CONFLICT",
        `A task titled "${title}" already exists.`,
      );
    }

    return this.model.create({ ...request, title });
  }

  changeStatus(request: UpdateTaskStatusRequest): Task {
    const existing = this.model.findById(request.id);

    if (existing === undefined) {
      throw new TaskServiceError(
        "NOT_FOUND",
        `Task "${request.id}" was not found.`,
      );
    }

    if (existing.status === request.status) {
      throw new TaskServiceError(
        "CONFLICT",
        `Task is already in status "${request.status}".`,
      );
    }

    const allowed = ALLOWED_TRANSITIONS[existing.status];

    if (!allowed.includes(request.status)) {
      throw new TaskServiceError(
        "CONFLICT",
        `Cannot move task from "${existing.status}" to "${request.status}".`,
        [
          `Allowed next statuses: ${
            allowed.length > 0 ? allowed.join(", ") : "none (terminal state)"
          }.`,
        ],
      );
    }

    const updated = this.model.updateStatus(request);

    if (updated === undefined) {
      throw new TaskServiceError(
        "NOT_FOUND",
        `Task "${request.id}" disappeared during the update.`,
      );
    }

    return updated;
  }

  getSummary(): TaskSummary {
    const tasks = this.model.findAll();
    const byStatus: Record<TaskStatus, number> = {
      todo: 0,
      in_progress: 0,
      done: 0,
      cancelled: 0,
    };

    for (const task of tasks) {
      byStatus[task.status] += 1;
    }

    return { total: tasks.length, byStatus };
  }
}
