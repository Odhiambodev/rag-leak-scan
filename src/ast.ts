import { createRequire } from "node:module";
import { Language, Node, Parser, Tree } from "web-tree-sitter";
import { SourceFile } from "./types.js";

type LanguageName = SourceFile["language"];

type ParserBundle = {
  parser: Parser;
  tree: Tree;
};

const require = createRequire(import.meta.url);
const wasmByLanguage: Record<LanguageName, string> = {
  javascript: require.resolve("tree-sitter-javascript/tree-sitter-javascript.wasm"),
  typescript: require.resolve("tree-sitter-typescript/tree-sitter-typescript.wasm"),
  python: require.resolve("tree-sitter-python/tree-sitter-python.wasm")
};

let initPromise: Promise<void> | undefined;
const languagePromises = new Map<LanguageName, Promise<Language>>();

export async function parseSourceFile(file: SourceFile): Promise<ParserBundle> {
  await initParser();
  const language = await loadLanguage(file.language);
  const parser = new Parser();
  parser.setLanguage(language);
  const tree = parser.parse(file.text);
  if (!tree) {
    parser.delete();
    throw new Error(`Unable to parse ${file.path}`);
  }
  return { parser, tree };
}

export function walk(node: Node, visit: (node: Node) => void): void {
  visit(node);
  for (const child of node.namedChildren) {
    walk(child, visit);
  }
}

export function nodeLine(node: Node): number {
  return node.startPosition.row + 1;
}

export function childText(node: Node | null | undefined): string {
  return node?.text ?? "";
}

function initParser(): Promise<void> {
  initPromise ??= Parser.init();
  return initPromise;
}

function loadLanguage(language: LanguageName): Promise<Language> {
  const existing = languagePromises.get(language);
  if (existing) {
    return existing;
  }

  const promise = Language.load(wasmByLanguage[language]);
  languagePromises.set(language, promise);
  return promise;
}
