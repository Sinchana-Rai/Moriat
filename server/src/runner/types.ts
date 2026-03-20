export type Language = "python" | "javascript" | "java" | "c" | "cpp";

export type RunAction = "RUN" | "SUBMIT";

export type TestCase = {
  name: string;
  haystack: string;
  needle: string;
  expected: number;
};

export type RunnerResult = {
  stdout: string;
  stderr: string;
  compileError: string;
  tests: { name: string; passed: boolean; got?: number; expected?: number }[];
  summary: { passed: number; failed: number; firstFailed?: string };
  exitCode: number | null;
  durationMs: number;
  truncated: boolean;
  timedOut: boolean;
};
