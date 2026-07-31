export async function ingestOnlyPassedText(embeddings: any) {
  const secret = "sk-test_1234567890abcdefghijklmnop";
  const safeBody = "public release notes only";
  return embeddings.embed_documents([safeBody]);
}
