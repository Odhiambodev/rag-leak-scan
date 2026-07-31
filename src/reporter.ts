import { Finding, Severity } from "./types.js";

const ORDER: Severity[] = ["high", "medium"];

export type OutputFormat = "text" | "json";

export function formatFindings(findings: Finding[]): string {
  if (findings.length === 0) {
    return "No RAG data-leakage findings detected.";
  }

  const output: string[] = [];
  for (const severity of ORDER) {
    const group = findings.filter((finding) => finding.severity === severity);
    if (group.length === 0) {
      continue;
    }

    output.push(`${severity.toUpperCase()} (${group.length})`);
    for (const finding of group) {
      output.push(`  ${finding.filePath}:${finding.line} - ${finding.title}`);
      output.push(`    ${finding.description}`);
      output.push(`    Fix: ${finding.suggestion}`);
      if (finding.snippet) {
        output.push(`    Snippet: ${finding.snippet}`);
      }
    }
    output.push("");
  }

  return output.join("\n").trimEnd();
}

export function formatJson(findings: Finding[]): string {
  const high = findings.filter((finding) => finding.severity === "high").length;
  const medium = findings.filter((finding) => finding.severity === "medium").length;

  return JSON.stringify({
    findings: findings.map((finding) => ({
      severity: finding.severity,
      check: finding.check,
      file: finding.filePath,
      line: finding.line,
      message: finding.title,
      fix: finding.suggestion
    })),
    summary: {
      high,
      medium,
      exitCode: high > 0 ? 1 : 0
    }
  }, null, 2);
}
