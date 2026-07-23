import { Finding, Severity } from "./types.js";

const ORDER: Severity[] = ["high", "medium"];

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
