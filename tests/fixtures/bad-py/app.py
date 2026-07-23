from llama_index.core import VectorStoreIndex

def ask(index: VectorStoreIndex, question: str):
    engine = index.as_query_engine(similarity_top_k=4)
    return engine.query(question)
