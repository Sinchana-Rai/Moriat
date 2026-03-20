import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { dockerRun } from "./docker.js";
import { buildHarness } from "./harness.js";
import { HIDDEN_TESTS, SAMPLE_TESTS } from "./tests.js";
import { Language, RunAction, RunnerResult } from "./types.js";

const MAX_OUTPUT_BYTES = 64 * 1024;

function truncateToBytes(s: string, maxBytes: number): { text: string; truncated: boolean } {
  const buf = Buffer.from(s, "utf-8");
  if (buf.length <= maxBytes) return { text: s, truncated: false };
  return { text: buf.subarray(0, maxBytes).toString("utf-8"), truncated: true };
}

function parseTests(stdout: string): { tests: RunnerResult["tests"]; summary: RunnerResult["summary"] } {
  const tests: RunnerResult["tests"] = [];

  for (const line of stdout.split(/\r?\n/)) {
    const match = line.match(/^TEST\s+(\S+)\s+(-?\d+)\s+(-?\d+)\s*$/);
    if (!match) continue;
    const name = match[1];
    const got = Number(match[2]);
    const expected = Number(match[3]);
    tests.push({ name, got, expected, passed: got === expected });
  }

  const failedTest = tests.find((t) => !t.passed);
  const passed = tests.filter((t) => t.passed).length;
  const failed = tests.length - passed;
  return { tests, summary: { passed, failed, firstFailed: failedTest?.name } };
}

function imageForLanguage(lang: Language): string {
  switch (lang) {
    case "python":
      return "python:3.12-slim";
    case "javascript":
      return "node:20-slim";
    case "java":
      return "eclipse-temurin:21-jdk";
    case "c":
    case "cpp":
      return "gcc:14";
  }
}

export async function runInSandbox(params: {
  language: Language;
  code: string;
  action: RunAction;
}): Promise<RunnerResult> {
  const { language, code, action } = params;
  const tests = action === "RUN" ? SAMPLE_TESTS : [...SAMPLE_TESTS, ...HIDDEN_TESTS];
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "attempt_run_"));

  try {
    const { files, entry } = buildHarness(language, tests);

    const userFileName =
      language === "python" ? "solution.py" :
      language === "javascript" ? "solution.cjs" :
      language === "java" ? "Solution.java" :
      language === "c" ? "solution.c" :
      "solution.cpp";

    await fs.writeFile(path.join(tmpDir, userFileName), code, "utf-8");
    for (const [name, content] of Object.entries(files)) {
      await fs.writeFile(path.join(tmpDir, name), content.trimStart(), "utf-8");
    }

    const started = Date.now();
    const proc = await dockerRun({
      image: imageForLanguage(language),
      workdirHost: tmpDir,
      command: entry,
      timeoutMs: action === "RUN" ? 2000 : 5000,
      memory: "256m",
      cpus: "1"
    });
    const finished = Date.now();

    const out = truncateToBytes(proc.stdout, MAX_OUTPUT_BYTES);
    const err = truncateToBytes(proc.stderr, MAX_OUTPUT_BYTES);
    const parsed = parseTests(out.text);

    const isCompiled = language === "java" || language === "c" || language === "cpp";
    const compileError = isCompiled && parsed.tests.length === 0 && err.text ? err.text : "";
    const stderr = compileError ? "" : err.text;

    const timeoutNotice = proc.timedOut ? `Execution timed out after ${action === "RUN" ? 2000 : 5000}ms.\n` : "";

    return {
      stdout: timeoutNotice + out.text,
      stderr,
      compileError,
      tests: parsed.tests,
      summary: parsed.summary,
      exitCode: proc.exitCode,
      durationMs: finished - started,
      truncated: out.truncated || err.truncated,
      timedOut: proc.timedOut
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
