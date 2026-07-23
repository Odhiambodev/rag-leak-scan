import { Finding, SourceFile } from "./types.js";

const VECTOR_CALL_PATTERNS = [
  /\.query\s*\(/,
  /\.search\s*\(/,
  /\.get\s*\(/,
  /\.withNearVector\s*\(/,
  /\.similarity_search\s*\(/,
  /\.as_retriever\s*\(/,
  /VectorStoreRetriever\s*\(/,
  /VectorIndexRetriever\s*\(/,
  /\.as_query_engine\s*\(/,
  /\.rpc\s*\(\s*["']match_documents["']/
];

const FILTER_PATTERN = /\b(filter|filters|where|metadata_filter|metadataFilters|namespace)\b/;
const TENANT_IDENTITY_PATTERN = /\b(user|tenant|org|organization|account|session|auth|owner|workspace|team)[A-Za-z0-9_.$-]*/i;

export function scanVectorFilters(file: SourceFile): Finding[] {
  const findings: Finding[] = [];
  const lines = file.text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!VECTOR_CALL_PATTERNS.some((pattern) => pattern.test(line))) {
      continue;
    }

    if (isLikelyNonVectorGet(line)) {
      continue;
    }

    const expression = collectExpression(lines, index);
    if (!FILTER_PATTERN.test(expression)) {
      findings.push({
        severity: "high",
        filePath: file.path,
        line: index + 1,
        title: "Vector retrieval has no tenant filter",
        description: "A vector query or retriever call does not include a filter, where clause, metadata filter, or namespace.",
        suggestion: "Scope every retrieval to the authenticated user, tenant, organization, account, or session before querying shared indexes.",
        snippet: line.trim()
      });
      continue;
    }

    if (!TENANT_IDENTITY_PATTERN.test(expression)) {
      findings.push({
        severity: "medium",
        filePath: file.path,
        line: index + 1,
        title: "Vector retrieval filter needs tenant review",
        description: "A filter is present, but it does not obviously reference user, tenant, organization, account, or session identity.",
        suggestion: "Confirm the filter enforces tenant isolation and cannot be controlled solely by the query text or document metadata.",
        snippet: line.trim()
      });
    }
  }

  return findings;
}

function collectExpression(lines: string[], start: number): string {
  const collected: string[] = [];
  let parenBalance = 0;
  let hasSeenOpen = false;

  for (let index = start; index < Math.min(lines.length, start + 20); index += 1) {
    const line = lines[index];
    collected.push(line);

    for (const char of line) {
      if (char === "(") {
        parenBalance += 1;
        hasSeenOpen = true;
      } else if (char === ")") {
        parenBalance -= 1;
      }
    }

    if (hasSeenOpen && parenBalance <= 0) {
      break;
    }
  }

  return collected.join("\n");
}

function isLikelyNonVectorGet(line: string): boolean {
  return /\.get\s*\(/.test(line) && !/\b(weaviate|vector|collection|client|index|query|near|className)\b/i.test(line);
}
