import { TaskController } from "./controllers/task.controller";
import { TaskModel } from "./models/task.model";
import { TaskService } from "./services/task.service";
import type { ApiResponse, Task, TaskSummary, TypedHandler } from "./types/api";

/* ------------------------------------------------------------------ */
/* Logging helpers                                                     */
/* ------------------------------------------------------------------ */

function formatTask(task: Task): string {
  return `#${task.id.slice(0, 8)} "${task.title}" [${task.status}/${task.priority}]`;
}

function formatTaskList(tasks: readonly Task[]): string {
  return tasks.length === 0
    ? "(empty)"
    : tasks.map((task) => formatTask(task)).join(" | ");
}

function formatSummary(summary: TaskSummary): string {
  return [
    `total=${summary.total}`,
    `todo=${summary.byStatus.todo}`,
    `in_progress=${summary.byStatus.in_progress}`,
    `done=${summary.byStatus.done}`,
    `cancelled=${summary.byStatus.cancelled}`,
  ].join(", ");
}

function printResponse<T>(
  label: string,
  response: ApiResponse<T>,
  format: (data: T) => string,
): void {
  if (response.success) {
    console.log(`PASS ${label}\n     ${format(response.data)}`);
    return;
  }

  console.log(
    `FAIL ${label}\n     [${response.error.code}] ${response.error.message}`,
  );

  if (response.error.details !== undefined) {
    for (const detail of response.error.details) {
      console.log(`       - ${detail}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Wiring                                                              */
/* ------------------------------------------------------------------ */

const model = new TaskModel();
const service = new TaskService(model);
const controller = new TaskController(service);

console.log("=== Task Tracker: strict TypeScript demo ===\n");

printResponse("list tasks (initially empty)", controller.listTasks(), formatTaskList);

const created = controller.createTask({
  title: "Write the project plan",
  description: "Outline scope and milestones",
  priority: "high",
});
printResponse("create valid task", created, formatTask);

if (!created.success) {
  throw new Error("Demo setup failed: could not create the initial task.");
}

const firstTaskId = created.data.id;

/* -------------------------- invalid creates ----------------------- */

printResponse(
  "create invalid task (missing title)",
  controller.createTask({ description: "This has no title" }),
  formatTask,
);

printResponse(
  "create invalid task (bad priority)",
  controller.createTask({ title: "Bad priority", priority: "urgent" }),
  formatTask,
);

printResponse(
  "create duplicate title",
  controller.createTask({ title: "write the project plan" }),
  formatTask,
);

/* -------------------------- status updates ------------------------ */

printResponse(
  "update status -> in_progress",
  controller.updateTaskStatus(firstTaskId, { status: "in_progress" }),
  formatTask,
);

printResponse(
  "update status -> done",
  controller.updateTaskStatus(firstTaskId, { status: "done" }),
  formatTask,
);

printResponse(
  "illegal transition (done -> todo)",
  controller.updateTaskStatus(firstTaskId, { status: "todo" }),
  formatTask,
);

printResponse(
  "update unknown id",
  controller.updateTaskStatus("missing-id", { status: "in_progress" }),
  formatTask,
);

printResponse(
  "update invalid status",
  controller.updateTaskStatus(firstTaskId, { status: "archived" }),
  formatTask,
);

/* ---------------------------- second task ------------------------- */

printResponse(
  "create second task",
  controller.createTask({ title: "Review pull requests", priority: "medium" }),
  formatTask,
);

/* ------------------------------ reads ----------------------------- */

printResponse("list tasks", controller.listTasks(), formatTaskList);
printResponse("get task by id", controller.getTask(firstTaskId), formatTask);
printResponse("get unknown task", controller.getTask("missing-id"), formatTask);
printResponse("task summary", controller.getSummary(), formatSummary);

/* ---------------------- typed handler alias ----------------------- */

const createTaskHandler: TypedHandler<unknown, Task> = (body) =>
  controller.createTask(body);

const handlerResponse = createTaskHandler({
  title: "Ship release notes",
  priority: "low",
});

if (handlerResponse.success) {
  console.log(`PASS typed handler\n     ${formatTask(handlerResponse.data)}`);
} else {
  console.log(
    `FAIL typed handler\n     [${handlerResponse.error.code}] ${handlerResponse.error.message}`,
  );
}
