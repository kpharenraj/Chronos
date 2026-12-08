# Chronos

Chronos is a personal timetable, todos, goals, reviews, and progress-tracking app. The client is a React/Vite PWA; the API is an Express/MongoDB service.

## Requirements

- Node.js 20 or newer
- npm
- MongoDB (local or hosted)

## Local setup

### Server

```sh
cd server
npm install
```

Copy `server/.env.example` to `server/.env` and set the values:

```dotenv
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/chronos
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:5173
```

Start the API:

```sh
npm run dev
```

The server listens on `PORT` (default `5000`). `GET /api/health` is a lightweight health check and does not query MongoDB.

### Client

```sh
cd client
npm install
```

Copy `client/.env.example` to `client/.env`:

```dotenv
VITE_API_URL=http://localhost:5000/api
```

Start Vite:

```sh
npm run dev
```

The client runs at `http://localhost:5173`. Vite environment variables are embedded at build time.

## Environment variables

| App | Variable | Required | Description |
| --- | --- | --- | --- |
| Server | `PORT` | No | HTTP port; defaults to `5000` when the host does not provide one. |
| Server | `MONGO_URI` | Yes | MongoDB connection string. |
| Server | `JWT_SECRET` | Yes | Secret used to sign authentication tokens. Use a unique, strong value in production. |
| Server | `CLIENT_URL` | Yes for browser clients | Comma-separated allowed browser origins, with no trailing paths, e.g. `https://chronos.vercel.app,https://chronos-preview.vercel.app`. Requests without an `Origin` header are also allowed. |
| Client | `VITE_API_URL` | Yes | API base URL, including `/api`, e.g. `https://chronos-api.example.com/api`. |

## Deployment

### API server

Deploy the `server` directory to a Node.js host with Node 20 or newer. Install dependencies with `npm install` and use `npm start`. Configure `MONGO_URI`, `JWT_SECRET`, and `CLIENT_URL` in the host's environment settings. The host-provided `PORT` is used automatically.

Set `CLIENT_URL` to every deployed frontend origin, separated by commas. For example:

```text
https://chronos.vercel.app,https://chronos-preview.vercel.app
```

### Vercel client

Import the `client` directory as the Vercel project root. Use `npm run build` as the build command and `dist` as the output directory. Set `VITE_API_URL` to the deployed API base URL, including `/api`. The included `client/vercel.json` rewrites client routes to `index.html` for React Router refreshes.

The client builds a PWA with automatic service-worker updates. API requests use network-only handling and are not cached.

## API endpoints

All API responses are JSON. Except for `GET /api/health`, routes require `Authorization: Bearer <token>` unless noted.

### Health and authentication

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Lightweight server health response: `{ "status": "ok" }`. |
| `POST` | `/api/auth/register` | Public | Register with `{ name, email, password }`. |
| `POST` | `/api/auth/login` | Public | Log in with `{ email, password }`. |
| `GET` | `/api/auth/me` | Protected | Return the authenticated user. |
| `PATCH` | `/api/auth/timezone` | Protected | Set `{ timezone }` to a valid IANA timezone. |
| `GET` | `/api/time` | Protected | Return the current UTC instant and the user's `{ today, timezone }`. |

Register and login optionally accept a `timezone`; existing accounts default to
`Asia/Kolkata`. Calendar dates use that saved timezone, while timestamps remain
UTC. Date-only todo deadlines and goal deadlines use `YYYY-MM-DD` strings.

### Blocks

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/blocks` | List the authenticated user's timetable blocks. |
| `POST` | `/api/blocks` | Create a fixed block, or a flexible block with `type: "flexible"` and 1-12 tasks. Task minutes cannot exceed the block duration. |
| `PUT` | `/api/blocks/:id` | Update a block, including its `type`, `tasks`, and optional `note`. |
| `DELETE` | `/api/blocks/:id` | Delete a block and its associated logs. |
| `POST` | `/api/blocks/copy-day` | Copy a weekday schedule; body includes `{ fromDay, toDays, replace }`. |
| `POST` | `/api/blocks/clear-day` | Remove a weekday from the user's blocks; body `{ day }`. |
| `POST` | `/api/blocks/:id/split` | Split one weekday out of a block; body `{ day }`. |

### Templates and task sessions

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/templates` | List available timetable templates. |
| `POST` | `/api/templates/apply` | Apply `{ template, mode: "append" | "replace", confirm }`. Replacement requires `confirm: true` and returns removed blocks; existing logs and task sessions are retained. |
| `GET` | `/api/sessions?from=YYYY-MM-DD&to=YYYY-MM-DD&block=<id>` | List the authenticated user's task sessions. |
| `POST` | `/api/sessions/start` | Start or resume `{ date, block, taskId }`; another active session is paused automatically. |
| `POST` | `/api/sessions/:id/pause` | Pause an active task session. |
| `POST` | `/api/sessions/:id/resume` | Resume a paused task session. |
| `POST` | `/api/sessions/:id/complete` | Complete a task session. |
| `POST` | `/api/sessions/:id/skip` | Skip a task session with `{ reason }`. |

Task sessions retain task title, planned duration, and category snapshots. Active timers use server time and are capped at the planned duration. Flexible-block statistics report fractional progress.

### Logs and todos

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/logs?from=YYYY-MM-DD&to=YYYY-MM-DD` | List logs in a date range. |
| `PUT` | `/api/logs` | Upsert a block log with `{ date, block, status, note }`. |
| `GET` | `/api/todos` | List the authenticated user's todos. |
| `POST` | `/api/todos` | Create a todo. |
| `PUT` | `/api/todos/:id` | Update a todo. |
| `DELETE` | `/api/todos/:id` | Delete a todo. |

### Goals, reviews, and statistics

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/goals` | List the authenticated user's goals. |
| `POST` | `/api/goals` | Create a goal. |
| `PUT` | `/api/goals/:id` | Update a goal. |
| `PATCH` | `/api/goals/:id/progress` | Change progress with `{ delta: 1 }` or `{ delta: -1 }`. |
| `DELETE` | `/api/goals/:id` | Delete a goal. |
| `GET` | `/api/reviews?from=YYYY-MM-DD&to=YYYY-MM-DD` | List daily reviews in a date range. |
| `PUT` | `/api/reviews` | Upsert a daily review with `{ date, rating, reflection }`. |
| `GET` | `/api/stats?from=YYYY-MM-DD&to=YYYY-MM-DD` | Get daily completion, category totals, streaks, and overall totals. Date parameters default to the last seven days when omitted. |

All protected data queries are scoped to the authenticated user.

Run the server integration tests with `cd server && npm test`. To migrate older block documents, set `MONGO_URI` and run `npm run migrate:flexible-blocks`; add `-- --dry-run` to report the number of documents that would change without writing.

Existing todo and goal date values were audited as UTC-midnight timestamps.
Convert those BSON dates to their unchanged UTC `YYYY-MM-DD` calendar strings
with `cd server && npm run migrate:date-only`; use
`npm run migrate:date-only -- --dry-run` to preview counts without writing. The
migration is idempotent and does not delete documents.
