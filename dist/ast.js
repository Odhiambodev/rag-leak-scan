import { createRequire } from "node:module";
import { Language, Parser } from "web-tree-sitter";

const require = createRequire(import.meta.url);
const wasmByLanguage = {
  javascript: require.resolve("tree-sitter-javascript/tree-sitter-javascript.wasm"),
  typescript: require.resolve("tree-sitter-typescript/tree-sitter-typescript.wasm"),
  python: require.resolve("tree-sitter-python/tree-sitter-python.wasm")
};

let initPromise;
const languagePromises = new Map();

export async function parseSourceFile(file) {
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

export function walk(node, visit) {
  visit(node);
  for (const child of node.namedChildren) {
    walk(child, visit);
  }
}

export function nodeLine(node) {
  return node.startPosition.row + 1;
}

export function childText(node) {
  return node?.text ?? "";
}

function initParser() {
  initPromise ??= Parser.init();
  return initPromise;
}

function loadLanguage(language) {
  const existing = languagePromises.get(language);
  if (existing) {
    return existing;
  }

  const promise = Language.load(wasmByLanguage[language]);
  languagePromises.set(language, promise);
  return promise;
}
