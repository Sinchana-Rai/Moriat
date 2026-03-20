import { Language, TestCase } from "./types.js";

export function buildHarness(language: Language, tests: TestCase[]): { files: Record<string, string>; entry: string[] } {
  const testsJson = JSON.stringify(tests);

  switch (language) {
    case "python":
      return {
        files: {
          "harness.py": `
import json
from solution import strStr

tests = json.loads('''${testsJson}''')
for t in tests:
    got = strStr(t["haystack"], t["needle"])
    print(f"TEST {t['name']} {got} {t['expected']}")
`
        },
        entry: ["python3", "harness.py"]
      };

    case "javascript":
      return {
        files: {
          "harness.cjs": `
const { strStr } = require("./solution.cjs");
const tests = ${testsJson};
for (const t of tests) {
  const got = strStr(t.haystack, t.needle);
  console.log("TEST " + t.name + " " + got + " " + t.expected);
}
`
        },
        entry: ["node", "harness.cjs"]
      };

    case "java":
      return {
        files: {
          "Main.java": `
import java.util.*;

public class Main {
  static class Test {
    String name;
    String haystack;
    String needle;
    int expected;

    Test(String name, String haystack, String needle, int expected) {
      this.name = name;
      this.haystack = haystack;
      this.needle = needle;
      this.expected = expected;
    }
  }

  public static void main(String[] args) {
    List<Test> tests = Arrays.asList(
${tests.map((t) => `      new Test("${escapeJava(t.name)}", "${escapeJava(t.haystack)}", "${escapeJava(t.needle)}", ${t.expected})`).join(",\n")}
    );

    Solution sol = new Solution();
    for (Test t : tests) {
      int got = sol.strStr(t.haystack, t.needle);
      System.out.println("TEST " + t.name + " " + got + " " + t.expected);
    }
  }
}
`
        },
        entry: ["bash", "-lc", "javac Main.java Solution.java && java Main"]
      };

    case "c":
      return {
        files: {
          "harness.c": `
#include <stdio.h>

int strStr(const char* haystack, const char* needle);

typedef struct {
  const char* name;
  const char* haystack;
  const char* needle;
  int expected;
} Test;

int main(void) {
  Test tests[] = {
${tests.map((t) => `    {"${escapeC(t.name)}", "${escapeC(t.haystack)}", "${escapeC(t.needle)}", ${t.expected}}`).join(",\n")}
  };

  int n = (int)(sizeof(tests) / sizeof(Test));
  for (int i = 0; i < n; i++) {
    int got = strStr(tests[i].haystack, tests[i].needle);
    printf("TEST %s %d %d\\n", tests[i].name, got, tests[i].expected);
  }
  return 0;
}
`
        },
        entry: ["bash", "-lc", "gcc -O2 -std=c11 -Wall -Wextra -o run harness.c solution.c && ./run"]
      };

    case "cpp":
      return {
        files: {
          "harness.cpp": `
#include <iostream>
#include <string>
#include <vector>
using namespace std;

int strStr(string haystack, string needle);

struct Test {
  string name;
  string haystack;
  string needle;
  int expected;
};

int main() {
  vector<Test> tests = {
${tests.map((t) => `    {"${escapeC(t.name)}", "${escapeC(t.haystack)}", "${escapeC(t.needle)}", ${t.expected}}`).join(",\n")}
  };

  for (const auto& t : tests) {
    int got = strStr(t.haystack, t.needle);
    cout << "TEST " << t.name << " " << got << " " << t.expected << "\\n";
  }
  return 0;
}
`
        },
        entry: ["bash", "-lc", "g++ -O2 -std=c++17 -Wall -Wextra -o run harness.cpp solution.cpp && ./run"]
      };
  }
}

function escapeC(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function escapeJava(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
