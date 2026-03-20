import { runInSandbox } from "./runner/runner.js";
import { Language } from "./runner/types.js";

const solutions: Record<Language, string> = {
  python: `def strStr(haystack: str, needle: str) -> int:\n    return haystack.find(needle)\n`,
  javascript: `function strStr(haystack, needle) {\n  return haystack.indexOf(needle);\n}\nmodule.exports = { strStr };\n`,
  java: `public class Solution {\n  public int strStr(String haystack, String needle) {\n    return haystack.indexOf(needle);\n  }\n}\n`,
  c: `#include <string.h>\nint strStr(const char* haystack, const char* needle) {\n  const char* p = strstr(haystack, needle);\n  return p ? (int)(p - haystack) : -1;\n}\n`,
  cpp: `#include <string>\nusing namespace std;\nint strStr(string haystack, string needle) {\n  auto pos = haystack.find(needle);\n  return pos == string::npos ? -1 : (int)pos;\n}\n`
};

async function main() {
  for (const language of Object.keys(solutions) as Language[]) {
    const result = await runInSandbox({ language, code: solutions[language], action: "SUBMIT" });
    console.log(`${language}: ${result.summary.passed} passed / ${result.summary.failed} failed, exit=${result.exitCode}, timedOut=${result.timedOut}`);
    if (result.summary.failed > 0 || result.compileError || result.stderr) {
      console.log(result.compileError || result.stderr || result.stdout);
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
