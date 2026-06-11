/**
 * POST /api/chat
 *
 * Student sends a question → RAG pipeline → LLM response.
 * Permission-aware: only retrieves content targeted at the student's group.
 */

import { Router, Request, Response } from "express";
import { requireAuth, requireRole } from "../middleware/auth";
import { answerQuestion, ChatMessage } from "../services/ai-agent";

const router = Router();

router.post(
  "/",
  requireAuth,
  requireRole("student"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { question, history } = req.body as {
        question?: string;
        history?: ChatMessage[];
      };

      if (!question || question.trim().length === 0) {
        res.status(400).json({ error: "Missing required field: question" });
        return;
      }

      if (question.length > 2000) {
        res.status(400).json({ error: "Question too long (max 2000 characters)" });
        return;
      }

      const user = req.user!;
      const answer = await answerQuestion(
        question.trim(),
        user.address,
        user.group,
        Array.isArray(history) ? history : [],
      );

      res.json({ answer, group: user.group });
    } catch (err) {
      console.error("[Chat] POST error:", err);
      res.status(500).json({ error: "Failed to generate response" });
    }
  },
);

export default router;
