import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { scanPath } from "../dist/scanner.js";

const fixtureRoot = path.join(process.cwd(), "tests", "fixtures");
const execFileAsync = promisify(execFile);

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

test("traces only variables passed into embedding calls", async () => {
  const findings = await scanPath(path.join(fixtureRoot, "trace-js"));

  assert.equal(findings.length, 0);
});

test("flags filters that do not reference tenant identity as medium", async () => {
  const findings = await scanPath(path.join(fixtureRoot, "medium-js"));

  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "medium");
  assert.equal(findings[0].check, "multi-tenant-bleed");
});

test("prints stable json output with exit summary", async () => {
  try {
    await execFileAsync(process.execPath, ["dist/cli.js", path.join(fixtureRoot, "bad-js"), "--format", "json"]);
    assert.fail("CLI should exit non-zero for high findings");
  } catch (error) {
    assert.ok(error && typeof error === "object" && "stdout" in error);
    const output = JSON.parse(String(error.stdout));
    assert.equal(output.summary.high, 2);
    assert.equal(output.summary.exitCode, 1);
    assert.equal(output.findings[0].check, "multi-tenant-bleed");
    assert.deepEqual(Object.keys(output.findings[0]), ["severity", "check", "file", "line", "message", "fix"]);
  }
});
