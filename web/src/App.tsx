import React, { useEffect, useMemo, useRef, useState } from "react";
import Editor, { OnMount } from "@monaco-editor/react";
import DOMPurify from "dompurify";
import { marked } from "marked";

const API_BASE = "http://localhost:3001";
const ATTEMPT_ID = "attempt_demo_001";

type Language = "python" | "javascript" | "java" | "c" | "cpp";

type Problem = {
  problemId: string;
  title: string;
  markdown: string;
  signatures: Record<string, string>;
};

type ExecResults = {
  stdout: string;
  stderr: string;
  compileError: string;
  durationMs: number;
  exitCode: number | null;
  truncated: boolean;
  timedOut: boolean;
  tests: { name: string; passed: boolean; got?: number; expected?: number }[];
  summary: { passed: number; failed: number; firstFailed?: string };
};

type AuditResponse = {
  attempt: {
    attempt_id: string;
    status: string;
    run_count: number;
    submit_count: number;
    started_at?: number;
    submitted_at?: number;
    failed_at?: number;
  };
  proctorEvents: {
    event_type: string;
    client_ts: number;
    server_ts: number;
    user_agent?: string;
    ip?: string;
  }[];
  executionLogs: {
    action: string;
    language: string;
    duration_ms: number;
    exit_code: number | null;
    started_ts: number;
    finished_ts: number;
    timed_out?: boolean;
    summary: { passed: number; failed: number; firstFailed?: string };
  }[];
};

const STARTER: Record<Language, string> = {
  python: `def strStr(haystack: str, needle: str) -> int:\n    return haystack.find(needle)\n`,
  javascript: `function strStr(haystack, needle) {\n  return haystack.indexOf(needle);\n}\n\nmodule.exports = { strStr };\n`,
  java: `public class Solution {\n  public int strStr(String haystack, String needle) {\n    return haystack.indexOf(needle);\n  }\n}\n`,
  c: `#include <string.h>\n\nint strStr(const char* haystack, const char* needle) {\n  const char* p = strstr(haystack, needle);\n  if (!p) return -1;\n  return (int)(p - haystack);\n}\n`,
  cpp: `#include <string>\nusing namespace std;\n\nint strStr(string haystack, string needle) {\n  auto pos = haystack.find(needle);\n  if (pos == string::npos) return -1;\n  return (int)pos;\n}\n`
};

function sanitizeMarkdown(md: string) {
  const html = marked.parse(md, { async: false }) as string;
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}

function formatTime(ts?: number) {
  return ts ? new Date(ts).toLocaleString() : "—";
}

export default function App() {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attemptStatus, setAttemptStatus] = useState("LOADING");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [showGate, setShowGate] = useState(true);
  const [locked, setLocked] = useState(true);
  const [language, setLanguage] = useState<Language>("javascript");
  const [code, setCode] = useState<string>(STARTER.javascript);
  const [output, setOutput] = useState<ExecResults | null>(null);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const alreadyFailedRef = useRef(false);

  const safeProblemHtml = useMemo(() => (problem ? sanitizeMarkdown(problem.markdown) : ""), [problem]);

  async function refreshAudit() {
    const res = await fetch(`${API_BASE}/attempts/${ATTEMPT_ID}/audit`);
    if (res.ok) setAudit(await res.json());
  }

  async function fetchAttemptAndProblem() {
    const attemptRes = await fetch(`${API_BASE}/attempts/${ATTEMPT_ID}`);
    const attempt = await attemptRes.json();
    setAttemptStatus(attempt.status);
    setStartedAt(attempt.started_at ?? null);

    const problemRes = await fetch(`${API_BASE}/problems/${attempt.problem_id}`);
    setProblem(await problemRes.json());

    setShowGate(attempt.status === "NOT_STARTED");
    setLocked(attempt.status !== "IN_PROGRESS");
    await refreshAudit();
  }

  useEffect(() => {
    fetchAttemptAndProblem().catch(console.error);
  }, []);

  useEffect(() => {
    if (attemptStatus !== "IN_PROGRESS") return;

    const fail = async (eventType: "TAB_HIDDEN" | "WINDOW_BLUR" | "PAGE_UNLOAD") => {
      if (alreadyFailedRef.current) return;
      alreadyFailedRef.current = true;
      setLocked(true);
      try {
        await fetch(`${API_BASE}/attempts/${ATTEMPT_ID}/proctor-events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType,
            clientTs: Date.now(),
            userAgent: navigator.userAgent
          })
        });
      } finally {
        setAttemptStatus("FAILED_PROCTORING");
        refreshAudit().catch(console.error);
      }
    };

    const onVisibility = () => {
      if (document.hidden) void fail("TAB_HIDDEN");
    };

    const onBlur = () => {
      void fail("WINDOW_BLUR");
    };

    const onBeforeUnload = () => {
      navigator.sendBeacon(
        `${API_BASE}/attempts/${ATTEMPT_ID}/proctor-events`,
        new Blob(
          [JSON.stringify({ eventType: "PAGE_UNLOAD", clientTs: Date.now(), userAgent: navigator.userAgent })],
          { type: "application/json" }
        )
      );
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [attemptStatus]);

  async function startAttempt() {
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/attempts/${ATTEMPT_ID}/start`, { method: "POST" });
      const data = await res.json();
      setAttemptStatus(data.attempt.status);
      setStartedAt(data.attempt.started_at ?? null);
      setShowGate(false);
      setLocked(false);
      alreadyFailedRef.current = false;
      await refreshAudit();
    } finally {
      setBusy(false);
    }
  }

  async function resetAttempt() {
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/attempts/${ATTEMPT_ID}/reset`, { method: "POST" });
      const data = await res.json();
      setAttemptStatus(data.attempt.status);
      setStartedAt(null);
      setOutput(null);
      setShowGate(true);
      setLocked(true);
      setCode(STARTER[language]);
      alreadyFailedRef.current = false;
      await refreshAudit();
    } finally {
      setBusy(false);
    }
  }

  async function execute(action: "RUN" | "SUBMIT") {
    setBusy(true);
    setOutput(null);
    try {
      const res = await fetch(`${API_BASE}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attemptId: ATTEMPT_ID, language, code, action })
      });

      const data = await res.json();
      if (res.status === 409) {
        setAttemptStatus(data.attemptStatus ?? "NOT_ACTIVE");
        setLocked(true);
        await refreshAudit();
        return;
      }

      setAttemptStatus(data.attemptStatus);
      setLocked(data.attemptStatus !== "IN_PROGRESS");
      setOutput(data.results);
      await refreshAudit();
    } finally {
      setBusy(false);
    }
  }

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.updateOptions({ contextmenu: false, readOnly: locked, domReadOnly: locked });

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, () => {});
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, () => {});
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, () => {});

    const node = editor.getDomNode();
    if (!node) return;

    const block = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const mod = event.ctrlKey || event.metaKey;
      if ((mod && (key === "v" || key === "c" || key === "x")) || (event.shiftKey && key === "insert")) {
        block(event);
      }
    };

    node.addEventListener("keydown", onKeyDown, true);
    node.addEventListener("paste", block as EventListener, true);
    node.addEventListener("copy", block as EventListener, true);
    node.addEventListener("cut", block as EventListener, true);
    node.addEventListener("contextmenu", block as EventListener, true);
    node.addEventListener("drop", block as EventListener, true);
    node.addEventListener("dragover", block as EventListener, true);

    editor.onDidDispose(() => {
      node.removeEventListener("keydown", onKeyDown, true);
      node.removeEventListener("paste", block as EventListener, true);
      node.removeEventListener("copy", block as EventListener, true);
      node.removeEventListener("cut", block as EventListener, true);
      node.removeEventListener("contextmenu", block as EventListener, true);
      node.removeEventListener("drop", block as EventListener, true);
      node.removeEventListener("dragover", block as EventListener, true);
    });
  };

  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly: locked, domReadOnly: locked, contextmenu: false });
  }, [locked]);

  const failed = attemptStatus === "FAILED_PROCTORING";
  const submitted = attemptStatus === "SUBMITTED";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">Qwasar Proctored Assessment</div>
        <span className="badge">Attempt {ATTEMPT_ID}</span>
        <span className={`status-pill status-${attemptStatus}`}>{attemptStatus}</span>
        <span className="badge">Started {startedAt ? new Date(startedAt).toLocaleTimeString() : "—"}</span>
        <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center" }}>
          <label className="badge">
            Language
            <select
              disabled={locked}
              value={language}
              onChange={(e) => {
                const next = e.target.value as Language;
                setLanguage(next);
                setCode(STARTER[next]);
              }}
            >
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
              <option value="java">Java</option>
              <option value="c">C</option>
              <option value="cpp">C++</option>
            </select>
          </label>
          <button className="ghost" disabled={busy} onClick={resetAttempt}>Reset Demo</button>
          <button disabled={locked || busy || failed || submitted} onClick={() => execute("RUN")}>Run</button>
          <button className="primary" disabled={locked || busy || failed || submitted} onClick={() => execute("SUBMIT")}>Submit</button>
        </div>
      </header>

      <div className="main-grid">
        <section className="panel problem-panel">
          <h2 style={{ marginTop: 0 }}>{problem?.title ?? "Loading problem..."}</h2>
          {problem && (
            <>
              <div dangerouslySetInnerHTML={{ __html: safeProblemHtml }} />
              <h3>Function signatures</h3>
              <pre className="signature-box">{Object.entries(problem.signatures).map(([k, v]) => `${k}:\n${v}\n\n`).join("")}</pre>
              <div className="metric-card">
                <strong>Implemented feedback items</strong>
                <ul>
                  <li>Working Run and Submit flow with Docker-backed execution</li>
                  <li>Audit panel for proctor events and execution metadata</li>
                  <li>Qwasar-inspired admissions-platform styling</li>
                  <li>Copy, paste, drag-drop, and tab-leave enforcement</li>
                </ul>
              </div>
            </>
          )}
        </section>

        <section className="panel right-grid">
          <div className="editor-wrap">
            <Editor
              height="100%"
              language={language === "cpp" ? "cpp" : language}
              value={code}
              onChange={(value) => setCode(value ?? "")}
              onMount={onMount}
              options={{
                automaticLayout: true,
                minimap: { enabled: false },
                fontSize: 14,
                readOnly: locked,
                domReadOnly: locked,
                contextmenu: false,
                scrollBeyondLastLine: false,
                wordWrap: "on"
              }}
              theme="vs-dark"
            />
          </div>

          <div className="lower-grid">
            <div className="output-panel">
              <h3 className="section-title">Run output</h3>
              {output ? (
                <>
                  <div className="meta-row">
                    <span className="badge">duration {output.durationMs}ms</span>
                    <span className="badge">exit {String(output.exitCode)}</span>
                    <span className="badge">timed out {String(output.timedOut)}</span>
                    <span className="badge">truncated {String(output.truncated)}</span>
                  </div>
                  <pre className="output-box">
{output.stdout}
{output.compileError ? `\n[compile]\n${output.compileError}\n` : ""}
{output.stderr ? `\n[stderr]\n${output.stderr}\n` : ""}
                  </pre>
                  <h4>Tests</h4>
                  {output.tests.length === 0 ? <div className="metric-card">No parsed test lines. Check compile or runtime output above.</div> : output.tests.map((test) => (
                    <div key={test.name} className={`test-item ${test.passed ? "test-pass" : "test-fail"}`}>
                      <span>{test.name}</span>
                      <span>{test.passed ? "PASSED" : `FAILED (got ${test.got}, expected ${test.expected})`}</span>
                    </div>
                  ))}
                  <div className="metric-card">
                    Summary: {output.summary.passed} passed / {output.summary.failed} failed
                    {output.summary.firstFailed ? ` · first failed: ${output.summary.firstFailed}` : ""}
                  </div>
                </>
              ) : (
                <div className="metric-card">Run or submit to see stdout, stderr, compile errors, and the parsed test summary.</div>
              )}
            </div>

            <aside className="audit-panel">
              <h3 className="section-title">Telemetry / Audit trail</h3>
              <div className="metric-card">
                <div><strong>Run count:</strong> {audit?.attempt?.run_count ?? 0}</div>
                <div><strong>Submit count:</strong> {audit?.attempt?.submit_count ?? 0}</div>
                <div><strong>Started:</strong> {formatTime(audit?.attempt?.started_at)}</div>
                <div><strong>Submitted:</strong> {formatTime(audit?.attempt?.submitted_at)}</div>
                <div><strong>Failed:</strong> {formatTime(audit?.attempt?.failed_at)}</div>
              </div>

              <h4>Execution logs</h4>
              {audit?.executionLogs?.length ? audit.executionLogs.slice().reverse().map((log, index) => (
                <div key={index} className="event-card">
                  <div><strong>{log.action}</strong> · {log.language}</div>
                  <div>{new Date(log.started_ts).toLocaleTimeString()} · {log.duration_ms}ms · exit {String(log.exit_code)}</div>
                  <div>{log.summary.passed} passed / {log.summary.failed} failed{log.summary.firstFailed ? ` · first failed ${log.summary.firstFailed}` : ""}</div>
                  <div>timed out: {String(Boolean(log.timed_out))}</div>
                </div>
              )) : <div className="metric-card">No execution logs yet.</div>}

              <h4>Proctor events</h4>
              {audit?.proctorEvents?.length ? audit.proctorEvents.slice().reverse().map((event, index) => (
                <div key={index} className="event-card">
                  <div><strong>{event.event_type}</strong></div>
                  <div>client: {new Date(event.client_ts).toLocaleTimeString()}</div>
                  <div>server: {new Date(event.server_ts).toLocaleTimeString()}</div>
                  <div style={{ color: "#9fb0d1" }}>{event.ip ?? "local"}</div>
                </div>
              )) : <div className="metric-card">No proctor events recorded.</div>}
            </aside>
          </div>
        </section>
      </div>

      {showGate && (
        <div className="overlay">
          <div className="modal">
            <h2>Proctored Exercise — Read Carefully</h2>
            <ul>
              <li>You may not leave this browser tab while the exercise is active.</li>
              <li>Switching tabs, changing windows, or minimizing will fail the attempt.</li>
              <li>Copy and paste into the editor is disabled.</li>
              <li>Click “I Understand, Start” to begin.</li>
            </ul>
            <div className="modal-actions">
              <button className="ghost" disabled={busy} onClick={() => { window.location.href = "about:blank"; }}>Exit</button>
              <button className="primary" disabled={busy} onClick={startAttempt}>I Understand, Start</button>
            </div>
          </div>
        </div>
      )}

      {failed && (
        <div className="overlay">
          <div className="modal" style={{ textAlign: "center" }}>
            <h1>Attempt Failed</h1>
            <p>You left the tab or window while the attempt was active.</p>
            <button className="primary" onClick={() => { window.location.href = "about:blank"; }}>Finish</button>
          </div>
        </div>
      )}

      {submitted && !failed && (
        <div className="overlay">
          <div className="modal" style={{ textAlign: "center" }}>
            <h1>Submitted</h1>
            <p>Your final submission is locked. Review the audit trail on the right if needed.</p>
            <button className="primary" onClick={() => { window.location.href = "about:blank"; }}>Finish</button>
          </div>
        </div>
      )}
    </div>
  );
}
