import {
  isNonEmptyString,
  parseCreateTaskRequest,
  parseUpdateTaskStatusRequest,
} from "../models/task.model";
import { TaskService, TaskServiceError } from "../services/task.service";
import type {
  ApiErrorCode,
  ApiErrorPayload,
  ApiFailure,
  ApiResponse,
  Task,
  TaskSummary,
} from "../types/api";

function failure(
  code: ApiErrorCode,
  message: string,
  details?: readonly string[],
): ApiFailure {
  return {
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  };
}

function toErrorPayload(error: TaskServiceError): ApiErrorPayload {
  return {
    code: error.code,
    message: error.message,
    ...(error.details !== undefined ? { details: error.details } : {}),
  };
}

export class TaskController {
  private readonly service: TaskService;

  constructor(service: TaskService) {
    this.service = service;
  }

  createTask(body: unknown): ApiResponse<Task> {
    const parsed = parseCreateTaskRequest(body);

    if (!parsed.ok) {
      return failure("VALIDATION_ERROR", "Request validation failed.", parsed.errors);
    }

    return this.execute(() => this.service.createTask(parsed.value));
  }

  updateTaskStatus(id: unknown, body: unknown): ApiResponse<Task> {
    const parsed = parseUpdateTaskStatusRequest(id, body);

    if (!parsed.ok) {
      return failure("VALIDATION_ERROR", "Request validation failed.", parsed.errors);
    }

    return this.execute(() => this.service.changeStatus(parsed.value));
  }

  getTask(id: unknown): ApiResponse<Task> {
    if (!isNonEmptyString(id)) {
      return failure("VALIDATION_ERROR", "Request validation failed.", [
        "`id` must be a non-empty string.",
      ]);
    }

    return this.execute(() => this.service.getTask(id));
  }

  listTasks(): ApiResponse<Task[]> {
    return this.execute(() => this.service.listTasks());
  }

  getSummary(): ApiResponse<TaskSummary> {
    return this.execute(() => this.service.getSummary());
  }

  private execute<T>(operation: () => T): ApiResponse<T> {
    try {
      return { success: true, data: operation() };
    } catch (error: unknown) {
      if (error instanceof TaskServiceError) {
        return { success: false, error: toErrorPayload(error) };
      }

      return failure("INTERNAL_ERROR", "An unexpected error occurred.");
    }
  }
}
