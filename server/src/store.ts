import fs from "node:fs";
import path from "node:path";

export type AttemptStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "FAILED_PROCTORING"
  | "FAILED_TECHNICAL"
  | "EXPIRED";

export type ProctorEventType = "TAB_HIDDEN" | "WINDOW_BLUR" | "PAGE_UNLOAD";

export type ProctorEvent = {
  attempt_id: string;
  event_type: ProctorEventType;
  client_ts: number;
  server_ts: number;
  user_agent?: string;
  ip?: string;
};

export type ExecutionLog = {
  attempt_id: string;
  action: "RUN" | "SUBMIT";
  language: string;
  started_ts: number;
  finished_ts: number;
  duration_ms: number;
  exit_code: number | null;
  stdout_len: number;
  stderr_len: number;
  truncated: boolean;
  timed_out?: boolean;
  summary: { passed: number; failed: number; firstFailed?: string };
};

export type Attempt = {
  attempt_id: string;
  problem_id: string;
  status: AttemptStatus;
  created_at: number;
  started_at?: number;
  submitted_at?: number;
  failed_at?: number;
  run_count: number;
  submit_count: number;
};

type StoreShape = {
  attempts: Record<string, Attempt>;
  proctor_events: ProctorEvent[];
  execution_logs: ExecutionLog[];
};

const DEFAULT_STORE: StoreShape = {
  attempts: {},
  proctor_events: [],
  execution_logs: []
};

export class JsonStore {
  private filePath: string;
  private store: StoreShape;

  constructor(filePath: string) {
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    this.store = this.load();
  }

  private load(): StoreShape {
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify(DEFAULT_STORE, null, 2), "utf-8");
      return structuredClone(DEFAULT_STORE);
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf-8")) as StoreShape;
      return {
        attempts: parsed.attempts ?? {},
        proctor_events: parsed.proctor_events ?? [],
        execution_logs: parsed.execution_logs ?? []
      };
    } catch {
      fs.writeFileSync(this.filePath, JSON.stringify(DEFAULT_STORE, null, 2), "utf-8");
      return structuredClone(DEFAULT_STORE);
    }
  }

  private persist() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.store, null, 2), "utf-8");
  }

  getAttempt(attemptId: string) {
    return this.store.attempts[attemptId];
  }

  upsertAttempt(attempt: Attempt) {
    this.store.attempts[attempt.attempt_id] = attempt;
    this.persist();
  }

  appendProctorEvent(event: ProctorEvent) {
    this.store.proctor_events.push(event);
    this.persist();
  }

  appendExecutionLog(log: ExecutionLog) {
    this.store.execution_logs.push(log);
    this.persist();
  }

  getAuditTrail(attemptId: string) {
    return {
      attempt: this.store.attempts[attemptId],
      proctorEvents: this.store.proctor_events.filter((e) => e.attempt_id === attemptId),
      executionLogs: this.store.execution_logs.filter((e) => e.attempt_id === attemptId)
    };
  }
}
