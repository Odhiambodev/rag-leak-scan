export async function answerQuestion(index: any, question: string, auth: { tenantId: string }) {
  return index.query({
    vector: [0.1, 0.2],
    topK: 5,
    filter: {
      tenantId: auth.tenantId
    }
  });
}
