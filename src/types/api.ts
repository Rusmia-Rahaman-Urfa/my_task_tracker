/**
 * Shared API contracts: unions, interfaces, generics, and typed handler aliases.
 */

export const TASK_STATUSES = ["todo", "in_progress", "done", "cancelled"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITY_LEVELS = ["low", "medium", "high", "critical"] as const;

export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly status: TaskStatus;
  readonly priority: PriorityLevel;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateTaskRequest {
  readonly title: string;
  readonly description?: string;
  readonly priority?: PriorityLevel;
}

export interface UpdateTaskStatusRequest {
  readonly id: string;
  readonly status: TaskStatus;
}

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL_ERROR";

export interface ApiErrorPayload {
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly details?: readonly string[];
}

export interface ApiSuccess<T> {
  readonly success: true;
  readonly data: T;
}

export interface ApiFailure {
  readonly success: false;
  readonly error: ApiErrorPayload;
}

/** Discriminated union so callers can narrow with `if (response.success)`. */
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

/** Generic result used by runtime validation helpers. */
export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: readonly string[] };

/** Typed handler alias for controller-style endpoints. */
export type TypedHandler<TInput, TOutput> = (
  input: TInput,
) => ApiResponse<TOutput>;

export interface TaskSummary {
  readonly total: number;
  readonly byStatus: Record<TaskStatus, number>;
}
