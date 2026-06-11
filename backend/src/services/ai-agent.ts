/**
 * AI Agent — RAG pipeline.
 *
 * 1. Index: announcements/documents are vectorised on write.
 * 2. Query: student question → retrieve relevant chunks (filtered by group).
 * 3. Generate: context + question → LLM API → answer.
 */

import { retrieve } from "./vector-store";

const LLM_BASE_URL = process.env.LLM_BASE_URL ?? "https://api.openai.com/v1";
const LLM_MODEL = process.env.LLM_MODEL ?? "gpt-4o-mini";
const LLM_API_KEY = process.env.LLM_API_KEY;

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * Answer a student's question using RAG.
 *
 * @param question    The student's question.
 * @param userAddress The student's wallet address (used in system prompt).
 * @param userGroup   The student's group for permission-filtered retrieval.
 * @param history     Optional prior conversation turns.
 */
export async function answerQuestion(
  question: string,
  userAddress: string,
  userGroup: string,
  history: ChatMessage[] = [],
): Promise<string> {
  // ── Step 1: Retrieve relevant context ─────────────────────────────────────
  const chunks = await retrieve(question, 5, userGroup);

  const context = chunks.length > 0
    ? chunks.map((c, i) => `[${i + 1}] ${c.text}`).join("\n\n")
    : "No relevant course information found.";

  // ── Step 2: Build messages ─────────────────────────────────────────────────
  const systemPrompt = `You are the Academic Assistant for a university course.
You answer students' questions strictly based on the provided course information.
You must NOT reveal information from groups the student does not belong to.

Student wallet: ${userAddress}
Student group: ${userGroup}

Relevant course context:
${context}

Rules:
- Only use information in the provided context.
- If the answer is not in the context, say "I don't have that information. Please check with your professor."
- Be concise and helpful.
- Never make up exam dates, deadlines, or grades.`;

  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history.slice(-6), // Keep last 3 turns for context window management
    { role: "user", content: question },
  ];

  // ── Step 3: Generate ───────────────────────────────────────────────────────
  if (!LLM_API_KEY) {
    // Development fallback: echo context summary
    return `[Dev mode — no LLM API key] Based on course data, here is the relevant context:\n\n${context}`;
  }

  const res = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages,
      max_tokens: 1024,
      temperature: 0.2, // Low temperature for factual responses
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`LLM API error ${res.status}: ${err}`);
  }

  const data = (await res.json()) as {
    choices: Array<{ message: { content: string } }>;
  };

  return data.choices[0]?.message.content ?? "I couldn't generate a response.";
}
