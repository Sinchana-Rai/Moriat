import express from "express";
import cors from "cors";
import path from "node:path";
import { z } from "zod";
import { JsonStore, ProctorEventType } from "./store.js";
import { PROBLEMS } from "./problems.js";
import { runInSandbox } from "./runner/runner.js";
import { Language } from "./runner/types.js";

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(cors({ origin: ["http://localhost:5173"], credentials: false }));

const store = new JsonStore(path.join(process.cwd(), "data", "store.json"));
const DEMO_ATTEMPT_ID = "attempt_demo_001";

function getIp(req: express.Request) {
  return req.socket.remoteAddress ?? undefined;
}

function requireActive(attemptId: string) {
  const attempt = store.getAttempt(attemptId);
  if (!attempt) return { ok: false as const, status: 404, body: { error: "NOT_FOUND" } };
  if (attempt.status !== "IN_PROGRESS") {
    return {
      ok: false as const,
      status: 409,
      body: { error: "ATTEMPT_NOT_ACTIVE", attemptStatus: attempt.status }
    };
  }
  return { ok: true as const, attempt };
}

if (!store.getAttempt(DEMO_ATTEMPT_ID)) {
  store.upsertAttempt({
    attempt_id: DEMO_ATTEMPT_ID,
    problem_id: "problem_strstr_001",
    status: "NOT_STARTED",
    created_at: Date.now(),
    run_count: 0,
    submit_count: 0
  });
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/attempts/:attemptId", (req, res) => {
  const attempt = store.getAttempt(req.params.attemptId);
  if (!attempt) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(attempt);
});

app.get("/attempts/:attemptId/audit", (req, res) => {
  const audit = store.getAuditTrail(req.params.attemptId);
  if (!audit.attempt) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(audit);
});

app.post("/attempts/:attemptId/reset", (req, res) => {
  const attempt = store.getAttempt(req.params.attemptId);
  if (!attempt) return res.status(404).json({ error: "NOT_FOUND" });

  attempt.status = "NOT_STARTED";
  attempt.started_at = undefined;
  attempt.submitted_at = undefined;
  attempt.failed_at = undefined;
  attempt.run_count = 0;
  attempt.submit_count = 0;
  store.upsertAttempt(attempt);
  res.json({ ok: true, attempt });
});

app.post("/attempts/:attemptId/start", (req, res) => {
  const attempt = store.getAttempt(req.params.attemptId);
  if (!attempt) return res.status(404).json({ error: "NOT_FOUND" });
  if (attempt.status !== "NOT_STARTED") {
    return res.status(409).json({ error: "INVALID_STATE", status: attempt.status });
  }

  attempt.status = "IN_PROGRESS";
  attempt.started_at = Date.now();
  store.upsertAttempt(attempt);
  res.json({ ok: true, attempt });
});

app.get("/problems/:problemId", (req, res) => {
  const problem = PROBLEMS[req.params.problemId];
  if (!problem) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(problem);
});

const proctorEventSchema = z.object({
  eventType: z.enum(["TAB_HIDDEN", "WINDOW_BLUR", "PAGE_UNLOAD"]),
  clientTs: z.number().int().nonnegative(),
  userAgent: z.string().optional()
});

app.post("/attempts/:attemptId/proctor-events", (req, res) => {
  const attempt = store.getAttempt(req.params.attemptId);
  if (!attempt) return res.status(404).json({ error: "NOT_FOUND" });

  const parsed = proctorEventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "BAD_REQUEST", details: parsed.error.flatten() });
  }

  const { eventType, clientTs, userAgent } = parsed.data;
  store.appendProctorEvent({
    attempt_id: attempt.attempt_id,
    event_type: eventType as ProctorEventType,
    client_ts: clientTs,
    server_ts: Date.now(),
    user_agent: userAgent,
    ip: getIp(req)
  });

  if (attempt.status === "IN_PROGRESS") {
    attempt.status = "FAILED_PROCTORING";
    attempt.failed_at = Date.now();
    store.upsertAttempt(attempt);
  }

  res.json({ ok: true, status: attempt.status });
});

const execSchema = z.object({
  attemptId: z.string().min(1),
  language: z.enum(["python", "javascript", "java", "c", "cpp"]),
  code: z.string().max(200_000),
  action: z.enum(["RUN", "SUBMIT"])
});

app.post("/execute", async (req, res) => {
  const parsed = execSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "BAD_REQUEST", details: parsed.error.flatten() });
  }

  const { attemptId, language, code, action } = parsed.data;
  const active = requireActive(attemptId);
  if (!active.ok) return res.status(active.status).json(active.body);

  const attempt = active.attempt;
  const startedTs = Date.now();

  try {
    const runner = await runInSandbox({ language: language as Language, code, action });
    const finishedTs = Date.now();

    if (action === "RUN") attempt.run_count += 1;
    if (action === "SUBMIT") attempt.submit_count += 1;

    store.appendExecutionLog({
      attempt_id: attempt.attempt_id,
      action,
      language,
      started_ts: startedTs,
      finished_ts: finishedTs,
      duration_ms: runner.durationMs,
      exit_code: runner.exitCode,
      stdout_len: Buffer.byteLength(runner.stdout, "utf-8"),
      stderr_len: Buffer.byteLength(runner.stderr || runner.compileError, "utf-8"),
      truncated: runner.truncated,
      timed_out: runner.timedOut,
      summary: runner.summary
    });

    if (action === "SUBMIT") {
      attempt.status = "SUBMITTED";
      attempt.submitted_at = Date.now();
    }
    store.upsertAttempt(attempt);

    return res.json({
      ok: true,
      attemptStatus: attempt.status,
      results: {
        stdout: runner.stdout,
        stderr: runner.stderr,
        compileError: runner.compileError,
        tests: runner.tests,
        summary: runner.summary,
        durationMs: runner.durationMs,
        exitCode: runner.exitCode,
        truncated: runner.truncated,
        timedOut: runner.timedOut
      }
    });
  } catch (error) {
    attempt.status = "FAILED_TECHNICAL";
    store.upsertAttempt(attempt);
    return res.status(500).json({ error: "FAILED_TECHNICAL", details: String((error as Error)?.message ?? error) });
  }
});

app.listen(3001, () => {
  console.log("Server running on http://localhost:3001");
  console.log("Demo attemptId:", DEMO_ATTEMPT_ID);
});
