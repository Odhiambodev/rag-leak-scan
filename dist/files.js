import { promises as fs } from "node:fs";
import path from "node:path";

const SUPPORTED_EXTENSIONS = new Set([".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".py"]);
const IGNORED_DIRS = new Set([".git", "node_modules", "dist", "build", ".next", ".venv", "venv", "__pycache__"]);

export async function collectSourceFiles(root) {
  const absoluteRoot = path.resolve(root);
  const files = [];

  async function walk(current) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(fullPath);
        }
        continue;
      }

      if (!entry.isFile()) {
        continue;
      }

      const extension = path.extname(entry.name);
      if (!SUPPORTED_EXTENSIONS.has(extension)) {
        continue;
      }

      files.push({
        path: path.relative(absoluteRoot, fullPath),
        text: await fs.readFile(fullPath, "utf8"),
        language: languageForExtension(extension)
      });
    }
  }

  await walk(absoluteRoot);
  return files;
}

function languageForExtension(extension) {
  if (extension === ".py") {
    return "python";
  }
  if (extension === ".ts" || extension === ".tsx") {
    return "typescript";
  }
  return "javascript";
}
