import { Node } from "web-tree-sitter";
import { childText, nodeLine, walk } from "./ast.js";
import { redactSnippet } from "./redact.js";
import { Finding, SourceFile } from "./types.js";

const EMBEDDING_METHODS = new Set(["embed_documents", "embed_query", "embed"]);
const EMBEDDING_CONSTRUCTORS = new Set(["Document"]);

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

export function scanEmbeddingLeaks(file: SourceFile, root: Node): Finding[] {
  const findings: Finding[] = [];

  walk(root, (node) => {
    if (!isEmbeddingCall(file, node)) {
      return;
    }

    const contexts = traceEmbeddingInputs(file, node);
    if (contexts.length === 0) {
      return;
    }

    let hasSecretFinding = false;
    for (const rule of SECRET_PATTERNS) {
      const context = contexts.find((candidate) => rule.pattern.test(candidate));
      if (!context) {
        continue;
      }

      hasSecretFinding = true;
      findings.push({
        severity: "high",
        check: "embedding-sensitive-data",
        filePath: file.path,
        line: nodeLine(node),
        title: "Secret-like value reaches embedding flow",
        description: `Embedding input is near ${rule.name}; secrets stored in vectors can be difficult to purge.`,
        suggestion: "Scrub secrets before embedding, block credential-shaped text at ingestion, and rotate any exposed key.",
        snippet: redactSnippet(context)
      });
      break;
    }

    if (hasSecretFinding) {
      return;
    }

    for (const rule of PII_PATTERNS) {
      const context = contexts.find((candidate) => rule.pattern.test(candidate));
      if (!context) {
        continue;
      }

      findings.push({
        severity: "medium",
        check: "embedding-sensitive-data",
        filePath: file.path,
        line: nodeLine(node),
        title: "PII-shaped value reaches embedding flow",
        description: `Embedding input is near ${rule.name}; confirm this data is allowed in the vector index.`,
        suggestion: "Redact or tokenize PII before embedding unless retention, access control, and deletion policies are explicit.",
        snippet: redactSnippet(context)
      });
      break;
    }
  });

  return dedupe(findings);
}

function isEmbeddingCall(file: SourceFile, node: Node): boolean {
  const callType = file.language === "python" ? "call" : "call_expression";
  if (node.type !== callType) {
    return false;
  }

  const callee = node.childForFieldName("function");
  const name = callee ? resolveName(file, callee).at(-1) : "";
  return Boolean(name && (EMBEDDING_METHODS.has(name) || EMBEDDING_CONSTRUCTORS.has(name)));
}

function resolveName(file: SourceFile, node: Node): string[] {
  if (node.type === "identifier" || node.type === "property_identifier") {
    return [node.text];
  }

  if (node.type === "attribute" || node.type === "member_expression") {
    const propertyField = file.language === "python" ? "attribute" : "property";
    return [
      ...resolveName(file, node.childForFieldName("object") ?? node.namedChild(0)!),
      ...resolveName(file, node.childForFieldName(propertyField) ?? node.namedChild(node.namedChildCount - 1)!)
    ];
  }

  return node.text ? [node.text] : [];
}

function traceEmbeddingInputs(file: SourceFile, call: Node): string[] {
  const args = call.childForFieldName("arguments");
  if (!args) {
    return [];
  }

  const contexts: string[] = [];
  const identifiers = new Set<string>();

  for (const arg of args.namedChildren) {
    if (arg.type === "string" || arg.type === "template_string") {
      contexts.push(arg.text);
      continue;
    }

    collectIdentifiers(arg, identifiers);
  }

  if (identifiers.size === 0) {
    return contexts;
  }

  const statement = nearestStatement(call);
  if (!statement) {
    return contexts;
  }

  for (let sibling = statement.previousNamedSibling; sibling; sibling = sibling.previousNamedSibling) {
    for (const assignment of assignmentsInStatement(file, sibling)) {
      if (identifiers.has(assignment.name)) {
        contexts.push(assignment.value);
      }
    }
  }

  return contexts;
}

function collectIdentifiers(node: Node, identifiers: Set<string>): void {
  if (node.type === "identifier") {
    identifiers.add(node.text);
  }
  for (const child of node.namedChildren) {
    collectIdentifiers(child, identifiers);
  }
}

function nearestStatement(node: Node): Node | undefined {
  let current: Node | null = node;
  while (current?.parent) {
    const parent = current.parent;
    if (["statement_block", "block", "module", "program"].includes(parent.type)) {
      return current;
    }
    current = parent;
  }
  return undefined;
}

function assignmentsInStatement(file: SourceFile, statement: Node): Array<{ name: string; value: string }> {
  const assignments: Array<{ name: string; value: string }> = [];

  walk(statement, (node) => {
    if (node.type === "variable_declarator") {
      const name = childText(node.childForFieldName("name"));
      const value = childText(node.childForFieldName("value"));
      if (name && value) {
        assignments.push({ name, value });
      }
      return;
    }

    if (node.type === "assignment_expression" || node.type === "assignment") {
      const left = node.childForFieldName("left") ?? node.childForFieldName("name");
      const right = node.childForFieldName("right") ?? node.childForFieldName("value");
      if (left?.type === "identifier" && right) {
        assignments.push({ name: left.text, value: right.text });
      }
    }

    if (file.language === "python" && node.type === "keyword_argument") {
      const name = childText(node.childForFieldName("name"));
      const value = childText(node.childForFieldName("value"));
      if (name && value) {
        assignments.push({ name, value });
      }
    }
  });

  return assignments;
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
