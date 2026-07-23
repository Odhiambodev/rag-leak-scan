const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{12,}/g,
  /AKIA[0-9A-Z]{12,}/g,
  /-----BEGIN [A-Z ]+PRIVATE KEY-----/g,
  /(?<=password\s*[:=]\s*["']?)[^"',\s]{6,}/gi,
  /(?<=api[_-]?key\s*[:=]\s*["']?)[^"',\s]{8,}/gi
];

export function redactSnippet(snippet: string): string {
  let redacted = snippet;
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, "[REDACTED]");
  }

  redacted = redacted.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]");
  redacted = redacted.replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[SSN]");
  return redacted.trim();
}
