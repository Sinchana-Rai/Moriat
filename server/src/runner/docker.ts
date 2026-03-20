import { spawn } from "node:child_process";

export type DockerRunOptions = {
  image: string;
  workdirHost: string;
  command: string[];
  timeoutMs: number;
  memory: string;
  cpus: string;
};

export async function dockerRun(opts: DockerRunOptions): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
}> {
  return new Promise((resolve) => {
    const args = [
      "run",
      "--rm",
      "--network", "none",
      "--memory", opts.memory,
      "--cpus", opts.cpus,
      "--pids-limit", "256",
      "--read-only",
      "--tmpfs", "/tmp:rw,size=64m",
      "-v", `${opts.workdirHost}:/work:rw`,
      "-w", "/work",
      opts.image,
      ...opts.command
    ];

    const child = spawn("docker", args, { stdio: ["ignore", "pipe", "pipe"] });

    let stdout = "";
    let stderr = "";
    let finished = false;
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, opts.timeoutMs);

    child.stdout.on("data", (d) => {
      stdout += d.toString("utf-8");
    });

    child.stderr.on("data", (d) => {
      stderr += d.toString("utf-8");
    });

    child.on("close", (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code, timedOut });
    });

    child.on("error", (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ stdout: "", stderr: String(err), exitCode: null, timedOut: false });
    });
  });
}
