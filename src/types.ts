export type Severity = "high" | "medium";

export type Finding = {
  severity: Severity;
  check: "multi-tenant-bleed" | "embedding-sensitive-data";
  filePath: string;
  line: number;
  title: string;
  description: string;
  suggestion: string;
  snippet?: string;
};

export type SourceFile = {
  path: string;
  text: string;
  language: "javascript" | "typescript" | "python";
};
