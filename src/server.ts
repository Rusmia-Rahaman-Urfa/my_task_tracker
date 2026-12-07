import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

import { TaskController } from "./controllers/task.controller";
import { TaskModel } from "./models/task.model";
import { TaskService } from "./services/task.service";
import type { ApiErrorCode, ApiFailure, ApiResponse } from "./types/api";

const PORT = readPort();
const PUBLIC_DIR = join(__dirname, "..", "public");
const MAX_BODY_BYTES = 1_000_000;

const ERROR_STATUS: Readonly<Record<ApiErrorCode, number>> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
};

const MIME_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

/* ------------------------------------------------------------------ */
/* App wiring                                                          */
/* ------------------------------------------------------------------ */

const model = new TaskModel();
const service = new TaskService(model);
const controller = new TaskController(service);

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

type BodyReadResult =
  | { readonly ok: true; readonly body: unknown }
  | { readonly ok: false };

function readPort(): number {
  const rawPort = process.env.PORT;
  const parsedPort = rawPort === undefined ? Number.NaN : Number(rawPort);

  return Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
}

function sendJson<T>(
  response: ServerResponse,
  status: number,
  payload: ApiResponse<T> | ApiFailure,
): void {
  const body = JSON.stringify(payload);

  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  response.end(body);
}

function sendText(
  response: ServerResponse,
  status: number,
  message: string,
): void {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(message),
    "Cache-Control": "no-store",
  });
  response.end(message);
}

function sendApiResponse<T>(
  response: ServerResponse,
  result: ApiResponse<T>,
  successStatus = 200,
): void {
  if (result.success) {
    sendJson(response, successStatus, result);
    return;
  }

  sendJson(response, ERROR_STATUS[result.error.code], result);
}

function readJsonBody(request: IncomingMessage): Promise<unknown> {
  return new Promise<unknown>((resolvePromise, rejectPromise) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let tooLarge = false;

    request.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;

      if (totalBytes > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }

      chunks.push(chunk);
    });

    request.on("end", () => {
      if (tooLarge) {
        rejectPromise(new HttpError(413, "Request body is too large."));
        return;
      }

      const rawBody = Buffer.concat(chunks).toString("utf8").trim();

      if (rawBody.length === 0) {
        resolvePromise(undefined);
        return;
      }

      try {
        const parsed: unknown = JSON.parse(rawBody);
        resolvePromise(parsed);
      } catch {
        rejectPromise(new HttpError(400, "Request body must be valid JSON."));
      }
    });

    request.on("error", (error: Error) => {
      rejectPromise(error);
    });
  });
}

async function readBody(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<BodyReadResult> {
  try {
    const body = await readJsonBody(request);
    return { ok: true, body };
  } catch (error: unknown) {
    if (error instanceof HttpError) {
      sendJson(response, error.status, {
        success: false,
        error: { code: "VALIDATION_ERROR", message: error.message },
      });
      return { ok: false };
    }

    throw error;
  }
}

function decodeId(rawId: string): string | undefined {
  try {
    return decodeURIComponent(rawId);
  } catch {
    return undefined;
  }
}

function sendNotFound(response: ServerResponse): void {
  sendJson(response, 404, {
    success: false,
    error: { code: "NOT_FOUND", message: "Resource not found." },
  });
}

function sendMethodNotAllowed(
  response: ServerResponse,
  method: string,
): void {
  sendJson(response, 405, {
    success: false,
    error: {
      code: "VALIDATION_ERROR",
      message: `Method ${method} is not allowed for this endpoint.`,
    },
  });
}

/* ------------------------------------------------------------------ */
/* API routing                                                         */
/* ------------------------------------------------------------------ */

async function handleApiRequest(
  method: string,
  pathname: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (pathname === "/api/tasks") {
    if (method === "GET") {
      sendApiResponse(response, controller.listTasks());
      return;
    }

    if (method === "POST") {
      const parsedBody = await readBody(request, response);

      if (!parsedBody.ok) {
        return;
      }

      sendApiResponse(response, controller.createTask(parsedBody.body), 201);
      return;
    }

    sendMethodNotAllowed(response, method);
    return;
  }

  if (pathname === "/api/tasks/summary") {
    if (method === "GET") {
      sendApiResponse(response, controller.getSummary());
      return;
    }

    sendMethodNotAllowed(response, method);
    return;
  }

  const statusMatch = /^\/api\/tasks\/([^/]+)\/status$/.exec(pathname);

  if (statusMatch !== null) {
    if (method !== "PATCH") {
      sendMethodNotAllowed(response, method);
      return;
    }

    const rawId = statusMatch[1];

    if (rawId === undefined) {
      sendNotFound(response);
      return;
    }

    const parsedBody = await readBody(request, response);

    if (!parsedBody.ok) {
      return;
    }

    const id = decodeId(rawId);

    if (id === undefined) {
      sendJson(response, 400, {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Task id is invalid." },
      });
      return;
    }

    sendApiResponse(response, controller.updateTaskStatus(id, parsedBody.body));
    return;
  }

  const taskMatch = /^\/api\/tasks\/([^/]+)$/.exec(pathname);

  if (taskMatch !== null) {
    if (method !== "GET") {
      sendMethodNotAllowed(response, method);
      return;
    }

    const rawId = taskMatch[1];

    if (rawId === undefined) {
      sendNotFound(response);
      return;
    }

    const id = decodeId(rawId);

    if (id === undefined) {
      sendJson(response, 400, {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Task id is invalid." },
      });
      return;
    }

    sendApiResponse(response, controller.getTask(id));
    return;
  }

  sendNotFound(response);
}

/* ------------------------------------------------------------------ */
/* Static file serving                                                 */
/* ------------------------------------------------------------------ */

async function serveStatic(
  pathname: string,
  response: ServerResponse,
): Promise<void> {
  let decodedPath: string;

  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendText(response, 400, "Bad request.");
    return;
  }

  const relativePath =
    decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  const filePath = resolve(PUBLIC_DIR, relativePath);

  if (
    filePath !== PUBLIC_DIR &&
    !filePath.startsWith(PUBLIC_DIR + sep)
  ) {
    sendText(response, 403, "Forbidden.");
    return;
  }

  try {
    const file = await readFile(filePath);
    const contentType =
      MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";

    response.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": file.length,
      "Cache-Control": "no-cache",
    });
    response.end(file);
  } catch {
    sendText(response, 404, "File not found.");
  }
}

/* ------------------------------------------------------------------ */
/* Request dispatcher                                                  */
/* ------------------------------------------------------------------ */

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const method = request.method ?? "GET";
  const requestUrl = request.url ?? "/";
  const url = new URL(
    requestUrl,
    `http://${request.headers.host ?? "localhost"}`,
  );

  if (url.pathname.startsWith("/api/")) {
    await handleApiRequest(method, url.pathname, request, response);
    return;
  }

  if (method !== "GET") {
    sendText(response, 405, "Method not allowed.");
    return;
  }

  await serveStatic(url.pathname, response);
}

const server = createServer((request, response) => {
  void handleRequest(request, response).catch((error: unknown) => {
    console.error("Unhandled request error:", error);

    if (response.headersSent) {
      response.end();
      return;
    }

    sendJson(response, 500, {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred.",
      },
    });
  });
});

server.listen(PORT, () => {
  console.log(`Task Tracker is running at http://localhost:${PORT}`);
  console.log("Press Ctrl+C to stop the server.");
});

process.on("SIGINT", () => {
  server.close(() => {
    console.log("\nServer stopped.");
    process.exit(0);
  });
});
