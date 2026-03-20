import { TestCase } from "./types.js";

export const SAMPLE_TESTS: TestCase[] = [
  { name: "sample_1", haystack: "hello", needle: "ll", expected: 2 },
  { name: "sample_2", haystack: "aaaaa", needle: "bba", expected: -1 }
];

export const HIDDEN_TESTS: TestCase[] = [
  { name: "hidden_1", haystack: "", needle: "", expected: 0 },
  { name: "hidden_2", haystack: "abc", needle: "", expected: 0 },
  { name: "hidden_3", haystack: "mississippi", needle: "issip", expected: 4 },
  { name: "hidden_4", haystack: "aaaaa", needle: "aaa", expected: 0 },
  { name: "hidden_5", haystack: "needle", needle: "needle", expected: 0 }
];
