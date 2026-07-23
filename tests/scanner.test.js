import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { scanPath } from "../dist/scanner.js";

const fixtureRoot = path.join(process.cwd(), "tests", "fixtures");

test("flags unfiltered vector query and embedded secret", async () => {
  const findings = await scanPath(path.join(fixtureRoot, "bad-js"));

  assert.ok(findings.some((finding) => finding.severity === "high" && finding.title.includes("no tenant filter")));
  assert.ok(findings.some((finding) => finding.severity === "high" && finding.title.includes("Secret-like")));
});

test("flags python LlamaIndex query engine without tenant filter", async () => {
  const findings = await scanPath(path.join(fixtureRoot, "bad-py"));

  assert.ok(findings.some((finding) => finding.severity === "high" && finding.filePath.endsWith("app.py")));
});

test("does not flag tenant-scoped vector query", async () => {
  const findings = await scanPath(path.join(fixtureRoot, "good-js"));

  assert.equal(findings.length, 0);
});
