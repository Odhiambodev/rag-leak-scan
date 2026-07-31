#!/usr/bin/env node
import path from "node:path";
import { formatFindings, formatJson, OutputFormat } from "./reporter.js";
import { scanPath } from "./scanner.js";

async function main(): Promise<void> {
  const { target, format } = parseArgs(process.argv.slice(2));
  const targetPath = path.resolve(process.cwd(), target);
  const findings = await scanPath(targetPath);

  console.log(format === "json" ? formatJson(findings) : formatFindings(findings));
  if (findings.some((finding) => finding.severity === "high")) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});

function parseArgs(args: string[]): { target: string; format: OutputFormat } {
  let target = ".";
  let format: OutputFormat = "text";

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--format") {
      const value = args[index + 1];
      if (value !== "json" && value !== "text") {
        throw new Error("--format must be either json or text");
      }
      format = value;
      index += 1;
      continue;
    }

    if (!arg.startsWith("--")) {
      target = arg;
    }
  }

  return { target, format };
}
