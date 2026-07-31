import { parseSourceFile } from "./ast.js";
import { collectSourceFiles } from "./files.js";
import { scanEmbeddingLeaks } from "./secrets.js";
import { scanVectorFilters } from "./vectorFilters.js";

export async function scanPath(targetPath) {
  const files = await collectSourceFiles(targetPath);
  const findings = [];

  for (const file of files) {
    const { parser, tree } = await parseSourceFile(file);
    try {
      findings.push(...scanVectorFilters(file, tree.rootNode));
      findings.push(...scanEmbeddingLeaks(file, tree.rootNode));
    } finally {
      tree.delete();
      parser.delete();
    }
  }

  return findings.sort((a, b) => {
    const severityOrder = severityRank(a.severity) - severityRank(b.severity);
    if (severityOrder !== 0) {
      return severityOrder;
    }
    const fileOrder = a.filePath.localeCompare(b.filePath);
    if (fileOrder !== 0) {
      return fileOrder;
    }
    return a.line - b.line;
  });
}

function severityRank(severity) {
  return severity === "high" ? 0 : 1;
}
