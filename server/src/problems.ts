export type Problem = {
  problemId: string;
  title: string;
  markdown: string;
  signatures: Record<string, string>;
};

export const PROBLEMS: Record<string, Problem> = {
  problem_strstr_001: {
    problemId: "problem_strstr_001",
    title: "Implement strStr",
    markdown: `
Implement \`strStr(haystack, needle)\`.

Return the index of the first occurrence of \`needle\` in \`haystack\`, or -1 if \`needle\` is not part of \`haystack\`.

**Examples**
- Input: haystack = "hello", needle = "ll"
- Output: 2

- Input: haystack = "aaaaa", needle = "bba"
- Output: -1

**Constraints**
- 0 <= haystack.length, needle.length <= 10^4
- Strings contain lowercase English letters.
`,
    signatures: {
      python: "def strStr(haystack: str, needle: str) -> int:",
      javascript: "function strStr(haystack, needle) { }",
      java: "class Solution { public int strStr(String haystack, String needle) { } }",
      c: "int strStr(const char* haystack, const char* needle) { }",
      cpp: "int strStr(std::string haystack, std::string needle) { }"
    }
  }
};
