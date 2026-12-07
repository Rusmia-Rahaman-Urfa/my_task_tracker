"use strict";

const STATUS_LABELS = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
  cancelled: "Cancelled",
};

const PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

const NEXT_STATUSES = {
  todo: ["in_progress", "cancelled"],
  in_progress: ["done", "cancelled"],
  done: [],
  cancelled: [],
};

const ACTION_LABELS = {
  in_progress: "Start",
  done: "Complete",
  cancelled: "Cancel",
};

const state = {
  tasks: [],
};

const form = document.querySelector("#task-form");
const titleInput = form.querySelector('input[name="title"]');
const descriptionInput = form.querySelector('textarea[name="description"]');
const prioritySelect = form.querySelector('select[name="priority"]');
const submitButton = form.querySelector('button[type="submit"]');
const formError = document.querySelector("#form-error");
const taskList = document.querySelector("#task-list");
const refreshButton = document.querySelector("#refresh");

const summaryNodes = {
  total: document.querySelector("#summary-total"),
  todo: document.querySelector("#summary-todo"),
  in_progress: document.querySelector("#summary-in-progress"),
  done: document.querySelector("#summary-done"),
  cancelled: document.querySelector("#summary-cancelled"),
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  let payload;

  try {
    payload = await response.json();
  } catch {
    throw new Error(`The server returned status ${response.status}.`);
  }

  if (!response.ok || !payload.success) {
    const error = payload && payload.error ? payload.error : {};
    const details =
      Array.isArray(error.details) && error.details.length > 0
        ? ` ${error.details.join(" ")}`
        : "";
    throw new Error(
      `${error.message || `Request failed with status ${response.status}.`}${details}`,
    );
  }

  return payload.data;
}

function formatDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "unknown";
  }

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function showError(message) {
  formError.textContent = message;
  formError.hidden = message.length === 0;
}

function setSubmitting(isSubmitting) {
  submitButton.disabled = isSubmitting;
  submitButton.textContent = isSubmitting ? "Adding..." : "Add task";
}

function renderSummary(summary) {
  const byStatus = summary && summary.byStatus ? summary.byStatus : {};

  summaryNodes.total.textContent = String(summary ? summary.total : 0);
  summaryNodes.todo.textContent = String(byStatus.todo || 0);
  summaryNodes.in_progress.textContent = String(byStatus.in_progress || 0);
  summaryNodes.done.textContent = String(byStatus.done || 0);
  summaryNodes.cancelled.textContent = String(byStatus.cancelled || 0);
}

function createTaskCard(task) {
  const card = document.createElement("article");
  card.className = `task status-${task.status}`;

  const top = document.createElement("div");
  top.className = "task-top";

  const title = document.createElement("h3");
  title.textContent = task.title;

  const priority = document.createElement("span");
  priority.className = `badge priority-${task.priority}`;
  priority.textContent = `${PRIORITY_LABELS[task.priority] || task.priority} priority`;

  top.append(title, priority);
  card.append(top);

  if (task.description) {
    const description = document.createElement("p");
    description.className = "task-description";
    description.textContent = task.description;
    card.append(description);
  }

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const status = document.createElement("span");
  status.className = `badge status-badge status-${task.status}`;
  status.textContent = STATUS_LABELS[task.status] || task.status;

  const timestamp = document.createElement("span");
  timestamp.className = "timestamp";
  timestamp.textContent = `Created ${formatDate(task.createdAt)}`;

  meta.append(status, timestamp);
  card.append(meta);

  const actions = document.createElement("div");
  actions.className = "task-actions";

  const nextStatuses = NEXT_STATUSES[task.status] || [];

  if (nextStatuses.length === 0) {
    const hint = document.createElement("span");
    hint.className = "terminal-hint";
    hint.textContent = task.status === "done" ? "Completed" : "Closed";
    actions.append(hint);
  } else {
    for (const nextStatus of nextStatuses) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `action action-${nextStatus}`;
      button.textContent = ACTION_LABELS[nextStatus] || nextStatus;
      button.dataset.taskId = task.id;
      button.dataset.status = nextStatus;
      actions.append(button);
    }
  }

  card.append(actions);

  return card;
}

function renderTasks() {
  taskList.replaceChildren();

  if (state.tasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";

    const heading = document.createElement("strong");
    heading.textContent = "No tasks yet";

    const hint = document.createElement("span");
    hint.textContent = "Add your first task using the form on the left.";

    empty.append(heading, hint);
    taskList.append(empty);
    return;
  }

  for (const task of state.tasks) {
    taskList.append(createTaskCard(task));
  }
}

async function loadAll() {
  const results = await Promise.all([
    api("/api/tasks"),
    api("/api/tasks/summary"),
  ]);

  const tasks = results[0];
  const summary = results[1];

  state.tasks = Array.isArray(tasks) ? tasks : [];
  renderTasks();
  renderSummary(summary);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");

  const title = titleInput.value.trim();
  const description = descriptionInput.value.trim();
  const priority = prioritySelect.value;

  if (title.length === 0) {
    showError("Please enter a task title.");
    titleInput.focus();
    return;
  }

  setSubmitting(true);

  try {
    const body = { title, priority };

    if (description.length > 0) {
      body.description = description;
    }

    await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify(body),
    });

    form.reset();
    prioritySelect.value = "medium";
    titleInput.focus();
    await loadAll();
  } catch (error) {
    showError(error instanceof Error ? error.message : "Could not create the task.");
  } finally {
    setSubmitting(false);
  }
});

taskList.addEventListener("click", async (event) => {
  const target = event.target;

  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  const taskId = target.dataset.taskId;
  const status = target.dataset.status;

  if (!taskId || !status) {
    return;
  }

  showError("");
  target.disabled = true;

  try {
    await api(`/api/tasks/${encodeURIComponent(taskId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    await loadAll();
  } catch (error) {
    showError(error instanceof Error ? error.message : "Could not update the task.");
    target.disabled = false;
  }
});

refreshButton.addEventListener("click", async () => {
  showError("");
  refreshButton.disabled = true;

  try {
    await loadAll();
  } catch (error) {
    showError(error instanceof Error ? error.message : "Could not refresh the tasks.");
  } finally {
    refreshButton.disabled = false;
  }
});

loadAll().catch((error) => {
  showError(
    error instanceof Error
      ? `Could not load tasks: ${error.message}`
      : "Could not load tasks.",
  );
});
