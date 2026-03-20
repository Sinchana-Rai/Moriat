# Proctored Coding Assessment Platform — Fixed Version

This package includes the missing feedback items from the MVP review:

- Working coding input and in-browser editing
- Automated coding tests across Python, JavaScript, Java, C, and C++
- Qwasar-inspired admissions-platform styling
- Visible telemetry / audit trail in the UI and via API

## Project structure

- `server/` — Express API + Docker sandbox runner
- `web/` — React + Monaco frontend

## Prerequisites

Install these first:

- Node.js 18+
- npm
- Docker Desktop

Verify:

```bash
node -v
npm -v
docker -v
docker ps
```

## 1) Install dependencies

Backend:

```bash
cd server
npm install
```

Frontend:

```bash
cd web
npm install
```

## 2) Pull Docker images once

```bash
docker pull python:3.12-slim
docker pull node:20-slim
docker pull gcc:14
docker pull eclipse-temurin:21-jdk
```

## 3) Run automated sandbox smoke tests

From `server/`:

```bash
npm test
```

Expected result: all five languages should report passing hidden tests.

## 4) Start the backend

From `server/`:

```bash
npm run dev
```

You should see:

```text
Server running on http://localhost:3001
Demo attemptId: attempt_demo_001
```

## 5) Start the frontend

From `web/` in a second terminal:

```bash
npm run dev
```

Open:

```text
http://localhost:5173
```

## What to verify in the UI

### A. Run / Submit

1. Click **I Understand, Start**
2. Keep the default JavaScript solution
3. Click **Run**
4. Confirm sample tests appear in the output pane
5. Click **Submit**
6. Confirm hidden tests run and attempt becomes `SUBMITTED`

### B. Editor input works

- Click inside Monaco and type manually
- Switching languages loads a starter template for that language
- Copy, paste, cut, drag-drop, and context menu are blocked

### C. Proctor fail

1. Reset demo with **Reset Demo**
2. Start again
3. Switch tabs or blur the window
4. Confirm full-screen **Attempt Failed** overlay appears
5. Confirm audit trail shows a `TAB_HIDDEN` or `WINDOW_BLUR` event

### D. Telemetry / Audit Trail

The right-side panel shows:

- Run count
- Submit count
- Execution logs
- Proctor events
- Runtime / exit code / pass-fail summary

There is also an API endpoint:

```text
GET http://localhost:3001/attempts/attempt_demo_001/audit
```

## Development reset

You can reset from the UI using **Reset Demo**, or remove:

```text
server/data/store.json
```

Then restart the backend.

## Notes

- `RUN` executes sample tests only
- `SUBMIT` executes sample + hidden tests and finalizes the attempt
- Docker networking is disabled
- Timeouts are 2 seconds for `RUN` and 5 seconds for `SUBMIT`
- Memory is limited to 256 MB
- Output is capped at 64 KB
