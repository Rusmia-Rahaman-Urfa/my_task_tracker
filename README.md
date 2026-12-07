# Task Tracker

A strict TypeScript task management demo with a typed model/service/controller architecture, an in-memory backend, and a responsive web dashboard.

The project demonstrates runtime validation of untrusted input, discriminated union responses, and typed business logic without using `any` or TypeScript error-suppression comments.

## Features

- Create tasks with a title, optional description, and priority
- Track tasks through a status workflow
- View live status counters and a task summary
- See clear validation, conflict, and not-found errors
- Responsive browser UI with no frontend build step
- Console demo that exercises valid and invalid scenarios
- Shared TypeScript contracts across every layer

## Tech Stack

- **Language:** TypeScript (strict mode)
- **Runtime:** Node.js with the built-in `node:http` server
- **Dev tooling:** `tsx` for direct TypeScript execution
- **Frontend:** Vanilla HTML, CSS, and JavaScript
- **Dependencies:** No runtime packages

## Project Structure

```
Task_Tracker/
├── public/
│   ├── app.js                  # Frontend logic and fetch calls
│   ├── index.html              # Task dashboard markup
│   └── styles.css              # Responsive styling
├── src/
│   ├── controllers/
│   │   └── task.controller.ts  # HTTP-style controller and response mapping
│   ├── models/
│   │   └── task.model.ts       # In-memory store, type guards, and parsers
│   ├── services/
│   │   └── task.service.ts     # Business rules and status transitions
│   ├── types/
│   │   └── api.ts              # Shared interfaces, unions, and generics
│   ├── index.ts                # Console demo entry point
│   └── server.ts               # HTTP server and static file serving
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.json
└── README.md
```

## Prerequisites

- Node.js 20 or newer
- npm (included with Node.js)

## Getting Started

Install the development dependencies:

```bat
cd /d E:\Task_Tracker
npm install
```

Type-check the project:

```bat
npx tsc --noEmit
```

### Run the website

```bat
npm run dev
```

Open <http://localhost:3000> in your browser. The server restarts automatically when source files change.

For a single run without file watching:

```bat
npm run serve
```

Press `Ctrl+C` in the terminal to stop the server.

### Run the console demo

```bat
npm start
```

This runs `src/index.ts`, which exercises the model, service, and controller directly and prints PASS/FAIL results for valid and invalid inputs.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the web server in watch mode |
| `npm run serve` | Start the web server once |
| `npm start` | Run the console demo |
| `npm run typecheck` | Run `tsc --noEmit` |

## API Reference

All API responses use a discriminated union:

**Success**

```json
{
  "success": true,
  "data": {}
}
```

**Failure**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": ["`title` must be a non-empty string."]
  }
}
```

### Error Codes

| Code | HTTP Status | Meaning |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Malformed or invalid input |
| `NOT_FOUND` | 404 | Requested task does not exist |
| `CONFLICT` | 409 | Duplicate title or illegal status transition |
| `INTERNAL_ERROR` | 500 | Unexpected server failure |

### Endpoints

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/tasks` | List all tasks |
| `GET` | `/api/tasks/:id` | Get a single task |
| `POST` | `/api/tasks` | Create a task |
| `PATCH` | `/api/tasks/:id/status` | Update a task's status |
| `GET` | `/api/tasks/summary` | Get task totals by status |

### Create a Task

```http
POST /api/tasks
Content-Type: application/json

{
  "title": "Write the project plan",
  "description": "Outline scope and milestones",
  "priority": "high"
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `title` | string | Yes | Must be non-empty and unique (case-insensitive) |
| `description` | string | No | Optional context |
| `priority` | string | No | `low`, `medium`, `high`, or `critical`; defaults to `medium` |

### Update Task Status

```http
PATCH /api/tasks/:id/status
Content-Type: application/json

{
  "status": "in_progress"
}
```

## Task Workflow

New tasks start in `todo`. Only these transitions are allowed:

| Current Status | Allowed Next Statuses |
| --- | --- |
| `todo` | `in_progress`, `cancelled` |
| `in_progress` | `done`, `cancelled` |
| `done` | None (terminal) |
| `cancelled` | None (terminal) |

Attempting any other transition returns a `409 CONFLICT` response. Setting a task to the status it already has also returns `CONFLICT`.

## Validation and Business Rules

- Request bodies are treated as `unknown` and validated at runtime.
- `title` must be a non-empty string after trimming.
- Duplicate titles are rejected case-insensitively.
- `priority` must be one of `low`, `medium`, `high`, or `critical`.
- `status` must be one of `todo`, `in_progress`, `done`, or `cancelled`.
- Unknown task IDs return `404 NOT_FOUND`.
- Invalid JSON and request bodies larger than 1 MB are rejected.

## Type Safety

- `strict: true` and `noUncheckedIndexedAccess: true`
- No `any` usage
- No `@ts-ignore`, `@ts-expect-error`, or `@ts-nocheck`
- Inputs validated with type guards and parser helpers
- Responses modeled as a discriminated `ApiResponse<T>` union
- Domain errors represented by a typed `TaskServiceError`

## Limitations

- Data is stored in memory and resets whenever the server restarts.
- There is no database, authentication, or multi-user support.
- The server is intended for local development and demonstration.

## License

This project is provided for educational and demonstration purposes.
