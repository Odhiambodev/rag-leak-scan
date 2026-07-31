export async function answerQuestion(index: any) {
  return index.query({
    vector: [0.1, 0.2],
    topK: 5,
    filter: {
      category: "docs"
    }
  });
}
