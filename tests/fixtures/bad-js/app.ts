import { OpenAIEmbeddings } from "langchain/embeddings/openai";

export async function answerQuestion(index: any, question: string) {
  return index.query({
    vector: [0.1, 0.2],
    topK: 5
  });
}

export async function ingestSecrets() {
  const body = "customer email jane@example.com with api_key='sk-test_1234567890abcdefghijklmnop'";
  const embeddings = new OpenAIEmbeddings();
  return embeddings.embed_documents([body]);
}
