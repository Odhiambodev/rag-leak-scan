import { promises as fs } from "node:fs";

const required = [
  "dist/cli.js",
  "dist/ast.js",
  "dist/scanner.js",
  "dist/vectorFilters.js",
  "dist/secrets.js",
  "dist/reporter.js",
  "dist/files.js",
  "dist/redact.js"
];

await Promise.all(required.map((file) => fs.access(file)));
console.log("Runtime files are present.");
