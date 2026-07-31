import { Node } from "web-tree-sitter";
import { childText, nodeLine, walk } from "./ast.js";
import { Finding, SourceFile } from "./types.js";

const FILTER_KEYS = new Set(["filter", "filters", "where", "metadata_filter", "metadataFilters", "namespace"]);
const TENANT_IDENTITY_PATTERN = /\b(user|tenant|org|organization|account|session|auth|owner|workspace|team)[A-Za-z0-9_.$-]*/i;
const VECTOR_METHODS = new Set([
  "query",
  "search",
  "get",
  "withNearVector",
  "similarity_search",
  "as_retriever",
  "as_query_engine"
]);
const VECTOR_CONSTRUCTORS = new Set(["VectorStoreRetriever", "VectorIndexRetriever"]);

export function scanVectorFilters(file: SourceFile, root: Node): Finding[] {
  const findings: Finding[] = [];

  walk(root, (node) => {
    if (!isCallNode(file, node)) {
      return;
    }

    const callee = resolveCallee(file, node);
    if (!isVectorCall(node, callee) || isLikelyNonVectorGet(callee)) {
      return;
    }

    const filter = findTenantFilter(file, node);
    if (!filter) {
      findings.push({
        severity: "high",
        check: "multi-tenant-bleed",
        filePath: file.path,
        line: nodeLine(node),
        title: "Vector retrieval has no tenant filter",
        description: "A vector query or retriever call does not include a filter, where clause, metadata filter, or namespace.",
        suggestion: "Scope every retrieval to the authenticated user, tenant, organization, account, or session before querying shared indexes.",
        snippet: firstLine(node.text)
      });
      return;
    }

    if (!TENANT_IDENTITY_PATTERN.test(filter.valueText)) {
      findings.push({
        severity: "medium",
        check: "multi-tenant-bleed",
        filePath: file.path,
        line: nodeLine(node),
        title: "Vector retrieval filter needs tenant review",
        description: "A filter is present, but it does not obviously reference user, tenant, organization, account, or session identity.",
        suggestion: "Confirm the filter enforces tenant isolation and cannot be controlled solely by the query text or document metadata.",
        snippet: firstLine(node.text)
      });
    }
  });

  return findings;
}

function isCallNode(file: SourceFile, node: Node): boolean {
  return file.language === "python" ? node.type === "call" : node.type === "call_expression";
}

function resolveCallee(file: SourceFile, call: Node): string[] {
  const callee = call.childForFieldName("function");
  if (!callee) {
    return [];
  }
  return file.language === "python" ? resolvePythonName(callee) : resolveJsName(callee);
}

function resolveJsName(node: Node): string[] {
  if (node.type === "identifier" || node.type === "property_identifier") {
    return [node.text];
  }
  if (node.type === "member_expression") {
    return [
      ...resolveJsName(node.childForFieldName("object") ?? node.namedChild(0)!),
      ...resolveJsName(node.childForFieldName("property") ?? node.namedChild(node.namedChildCount - 1)!)
    ];
  }
  if (node.type === "new_expression") {
    return resolveJsName(node.childForFieldName("constructor") ?? node.namedChild(0)!);
  }
  return node.text ? [node.text] : [];
}

function resolvePythonName(node: Node): string[] {
  if (node.type === "identifier") {
    return [node.text];
  }
  if (node.type === "attribute") {
    return [
      ...resolvePythonName(node.childForFieldName("object") ?? node.namedChild(0)!),
      ...resolvePythonName(node.childForFieldName("attribute") ?? node.namedChild(node.namedChildCount - 1)!)
    ];
  }
  return node.text ? [node.text] : [];
}

function isVectorCall(call: Node, callee: string[]): boolean {
  const method = callee.at(-1) ?? "";
  if (VECTOR_CONSTRUCTORS.has(method)) {
    return true;
  }
  if (method === "rpc") {
    return call.text.includes("match_documents");
  }
  return VECTOR_METHODS.has(method);
}

function findTenantFilter(file: SourceFile, call: Node): { valueText: string } | undefined {
  const args = call.childForFieldName("arguments");
  if (!args) {
    return undefined;
  }

  for (const arg of args.namedChildren) {
    if (file.language === "python" && arg.type === "keyword_argument") {
      const key = childText(arg.childForFieldName("name"));
      if (FILTER_KEYS.has(key)) {
        return { valueText: childText(arg.childForFieldName("value")) };
      }
    }

    const pair = findFilterPair(arg);
    if (pair) {
      return pair;
    }
  }

  return undefined;
}

function findFilterPair(node: Node): { valueText: string } | undefined {
  if (node.type === "pair") {
    const key = normalizeKey(childText(node.childForFieldName("key")));
    if (FILTER_KEYS.has(key)) {
      return { valueText: childText(node.childForFieldName("value")) };
    }
  }

  for (const child of node.namedChildren) {
    const found = findFilterPair(child);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function normalizeKey(text: string): string {
  return text.trim().replace(/^["']|["']$/g, "");
}

function isLikelyNonVectorGet(callee: string[]): boolean {
  const method = callee.at(-1);
  if (method !== "get") {
    return false;
  }
  return !callee.some((part) => /\b(weaviate|vector|collection|client|index|query|near|className)\b/i.test(part));
}

function firstLine(text: string): string {
  return text.split(/\r?\n/, 1)[0].trim();
}
