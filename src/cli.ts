#!/usr/bin/env node
import path from "node:path";
import { formatFindings } from "./reporter.js";
import { scanPath } from "./scanner.js";

async function main(): Promise<void> {
  const target = process.argv[2] ?? ".";
  const targetPath = path.resolve(process.cwd(), target);
  const findings = await scanPath(targetPath);

  console.log(formatFindings(findings));
  if (findings.some((finding) => finding.severity === "high")) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
