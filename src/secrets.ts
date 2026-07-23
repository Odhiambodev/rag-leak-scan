import { Finding, SourceFile } from "./types.js";
import { redactSnippet } from "./redact.js";

const EMBEDDING_CALL_PATTERNS = [
  /\.embed_documents\s*\(/,
  /\.embed_query\s*\(/,
  /\.embed\s*\(/,
  /Document\s*\(/
];

const SECRET_PATTERNS = [
  { name: "OpenAI-style API key", pattern: /sk-[A-Za-z0-9_-]{20,}/ },
  { name: "AWS access key", pattern: /AKIA[0-9A-Z]{16}/ },
  { name: "private key material", pattern: /-----BEGIN [A-Z ]+PRIVATE KEY-----/ },
  { name: "password-like literal", pattern: /password\s*[:=]\s*["'][^"']{8,}["']/i },
  { name: "API key literal", pattern: /api[_-]?key\s*[:=]\s*["'][^"']{12,}["']/i },
  { name: "high-entropy token", pattern: /["'][A-Za-z0-9+/=_-]{32,}["']/ }
];

const PII_PATTERNS = [
  { name: "email address", pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { name: "SSN-shaped value", pattern: /\b\d{3}-\d{2}-\d{4}\b/ },
  { name: "phone-shaped value", pattern: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/ }
];

export function scanEmbeddingLeaks(file: SourceFile): Finding[] {
  const findings: Finding[] = [];
  const lines = file.text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!EMBEDDING_CALL_PATTERNS.some((pattern) => pattern.test(line))) {
      continue;
    }

    const windowStart = Math.max(0, index - 8);
    const windowEnd = Math.min(lines.length, index + 8);
    const context = lines.slice(windowStart, windowEnd).join("\n");

    let hasSecretFinding = false;
    for (const rule of SECRET_PATTERNS) {
      if (!rule.pattern.test(context)) {
        continue;
      }

      hasSecretFinding = true;
      findings.push({
        severity: "high",
        filePath: file.path,
        line: index + 1,
        title: "Secret-like value reaches embedding flow",
        description: `Embedding input is near ${rule.name}; secrets stored in vectors can be difficult to purge.`,
        suggestion: "Scrub secrets before embedding, block credential-shaped text at ingestion, and rotate any exposed key.",
        snippet: redactSnippet(findTriggerLine(lines, windowStart, windowEnd, rule.pattern) ?? line)
      });
      break;
    }

    if (hasSecretFinding) {
      continue;
    }

    for (const rule of PII_PATTERNS) {
      if (!rule.pattern.test(context)) {
        continue;
      }

      findings.push({
        severity: "medium",
        filePath: file.path,
        line: index + 1,
        title: "PII-shaped value reaches embedding flow",
        description: `Embedding input is near ${rule.name}; confirm this data is allowed in the vector index.`,
        suggestion: "Redact or tokenize PII before embedding unless retention, access control, and deletion policies are explicit.",
        snippet: redactSnippet(findTriggerLine(lines, windowStart, windowEnd, rule.pattern) ?? line)
      });
      break;
    }
  }

  return dedupe(findings);
}

function findTriggerLine(lines: string[], start: number, end: number, pattern: RegExp): string | undefined {
  for (let index = start; index < end; index += 1) {
    if (pattern.test(lines[index])) {
      return lines[index].trim();
    }
  }
  return undefined;
}

function dedupe(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  return findings.filter((finding) => {
    const key = `${finding.severity}:${finding.filePath}:${finding.line}:${finding.title}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
