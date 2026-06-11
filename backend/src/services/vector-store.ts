/**
 * In-memory vector store for RAG (Retrieval Augmented Generation).
 *
 * Stores chunks with their embeddings and metadata. For production,
 * replace with ChromaDB, Pinecone, or similar persistent store.
 *
 * Embeddings are generated via the LLM API's embedding endpoint.
 */

export interface VectorEntry {
  id: string;
  text: string;
  embedding: number[];
  metadata: {
    type: "announcement" | "document";
    sourceId: bigint | string;
    targetGroup: string;
    category?: string;
    fileName?: string;
    timestamp: number;
  };
}

const store: VectorEntry[] = [];

/**
 * Generate embeddings by calling the LLM API's embedding endpoint.
 */
async function embed(text: string): Promise<number[]> {
  const apiKey = process.env.LLM_API_KEY;
  const baseUrl = process.env.LLM_BASE_URL ?? "https://api.openai.com/v1";

  if (!apiKey) {
    // Fallback: return a deterministic pseudo-embedding for development
    // (NOT suitable for production — replace with a real embedding model)
    const bytes = Buffer.from(text, "utf-8");
    const vec = new Array(128).fill(0).map((_, i) => (bytes[i % bytes.length] ?? 0) / 255);
    return vec;
  }

  const res = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: process.env.EMBEDDING_MODEL ?? "text-embedding-3-small",
      input: text,
    }),
  });

  if (!res.ok) {
    throw new Error(`Embedding API error: ${res.status} ${await res.text()}`);
  }

  const data = (await res.json()) as { data: Array<{ embedding: number[] }> };
  return data.data[0]!.embedding;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
    normA += (a[i] ?? 0) ** 2;
    normB += (b[i] ?? 0) ** 2;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Chunk text into overlapping segments for better retrieval coverage.
 */
function chunkText(text: string, chunkSize = 400, overlap = 50): string[] {
  const words = text.split(/\s+/);
  const chunks: string[] = [];
  let i = 0;
  while (i < words.length) {
    chunks.push(words.slice(i, i + chunkSize).join(" "));
    i += chunkSize - overlap;
  }
  return chunks;
}

/**
 * Index a piece of content (announcement or document text) into the vector store.
 */
export async function indexContent(
  text: string,
  metadata: Omit<VectorEntry["metadata"], never>,
  idPrefix: string,
): Promise<void> {
  const chunks = chunkText(text);
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const embedding = await embed(chunk);
    store.push({
      id: `${idPrefix}-chunk-${i}`,
      text: chunk,
      embedding,
      metadata,
    });
  }
}

/**
 * Retrieve the top-K most similar chunks for a given query,
 * filtered to only include chunks accessible by the student's group.
 *
 * @param query      The student's question text.
 * @param topK       Number of chunks to retrieve.
 * @param userGroup  The student's group ("MF1", "MF2", etc.).
 */
export async function retrieve(
  query: string,
  topK: number,
  userGroup: string,
): Promise<VectorEntry[]> {
  if (store.length === 0) return [];

  const queryEmbedding = await embed(query);

  // Permission filter: only serve entries for "all" or the student's own group
  const accessible = store.filter(
    (e) => e.metadata.targetGroup === "all" || e.metadata.targetGroup === userGroup,
  );

  const scored = accessible
    .map((entry) => ({
      entry,
      score: cosineSimilarity(queryEmbedding, entry.embedding),
    }))
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map((s) => s.entry);
}

export function getStoreSize(): number {
  return store.length;
}

export function clearStore(): void {
  store.length = 0;
}
