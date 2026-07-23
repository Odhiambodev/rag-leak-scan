# RAG Leak Scan

`rag-leak-scan` is a v0 CLI scanner for two high-severity data-leakage classes in Retrieval-Augmented Generation codebases:

1. Shared vector retrieval without a user, tenant, organization, account, or session filter.
2. Secret-like or PII-shaped values flowing into embedding ingestion.

It is aimed at solo developers and small teams shipping LangChain, LlamaIndex, Vercel AI SDK, Pinecone, Weaviate, Chroma, Qdrant, or Supabase pgvector apps.

## Install

```bash
npm install
npm run build
```

Run locally:

```bash
npx rag-leak-scan .
```

## Example Finding

```text
HIGH (1)
  src/rag.ts:8 - Vector retrieval has no tenant filter
    A vector query or retriever call does not include a filter, where clause, metadata filter, or namespace.
    Fix: Scope every retrieval to the authenticated user, tenant, organization, account, or session before querying shared indexes.
```

The command exits non-zero when any High severity finding exists, which lets it gate CI.

## v0 Checks

### Multi-Tenant Bleed

Flags vector query and retriever calls that do not include `filter`, `where`, `metadata_filter`, or `namespace`. If a filter exists but does not obviously reference user or tenant identity, the scanner reports Medium severity for manual review.

Recognized patterns include Pinecone and Chroma `.query(...)`, Qdrant `.search(...)`, Weaviate-style `.get(...)` or `.withNearVector(...)`, Supabase `.rpc("match_documents", ...)`, LangChain retrievers, `.similarity_search(...)`, and LlamaIndex query engine/retriever creation.

### Secrets Or PII In Embeddings

Flags embedding calls near hardcoded secret or PII patterns, including OpenAI-style keys, AWS keys, private-key headers, password/API-key literals, high-entropy tokens, email addresses, phone-shaped values, and SSN-shaped values. Snippets are redacted before display.

## Current Implementation Note

The v0 scanner currently uses conservative lexical call-expression windows around known RAG APIs so it can run as a small dependency-free CLI while the AST layer is hardened. The next implementation step is replacing those windows with `tree-sitter`, `tree-sitter-javascript`, `tree-sitter-typescript`, and `tree-sitter-python` call-expression traversal.

## Non-Goals

- No dynamic endpoint testing.
- No open vector-store instance checks.
- No retrieval enumeration or rate-limit checks.
- No system-prompt leakage detection.
- No dashboard.
- No auto-fix.
