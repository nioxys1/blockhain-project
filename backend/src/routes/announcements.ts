/**
 * POST /api/announcement
 *
 * Professor publishes a new announcement:
 * 1. Receives { title, content, category, targetGroup } in body.
 * 2. Computes SHA-256 hash of the content.
 * 3. Calls AnnouncementLog.publish() on-chain.
 * 4. Indexes the content in the vector store for RAG queries.
 */

import { Router, Request, Response } from "express";
import { encodeFunctionData } from "viem";
import { requireAuth, requireRole } from "../middleware/auth";
import { sha256ToBytes32, fetchAllAnnouncementEvents, getAnnouncementCount, getAcknowledgmentStatus } from "../services/blockchain";
import { indexContent } from "../services/vector-store";
import { ANNOUNCEMENT_LOG_ADDRESS, AnnouncementLogAbi } from "../config/contracts";

const router = Router();

/**
 * In-memory content cache — maps announcement on-chain id to the original
 * title + content submitted by the professor. On-chain we only store the hash;
 * the backend keeps the plaintext so students can read announcements.
 * In production this would be a database.
 */
const contentCache = new Map<string, { title: string; content: string }>();

// GET /api/announcements — list all announcements, filtered by caller's group
router.get("/", requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const events = await fetchAllAnnouncementEvents();

    const filtered = events.filter(
      (e) => e.targetGroup === "all" || e.targetGroup === user.group,
    );

    // For students, check which ones they have acknowledged
    const announcementsOut = await Promise.all(
      filtered.map(async (e) => {
        const idStr = e.id.toString();
        const cached = contentCache.get(idStr);
        let acknowledged = false;
        if (user.role === "student") {
          try {
            const status = await getAcknowledgmentStatus(e.id, user.address);
            acknowledged = status.acknowledged;
          } catch {}
        }
        return {
          id: idStr,
          title: cached?.title ?? `Announcement #${idStr}`,
          content: cached?.content ?? "",
          contentHash: e.contentHash,
          category: e.category,
          targetGroup: e.targetGroup,
          publisher: e.publisher,
          timestamp: e.timestamp.toString(),
          blockNumber: e.blockNumber.toString(),
          acknowledged,
        };
      }),
    );

    res.json({ announcements: announcementsOut });
  } catch (err) {
    console.error("[Announcements] GET error:", err);
    res.status(500).json({ error: "Failed to fetch announcements" });
  }
});

// POST /api/announcement — professor publishes
router.post(
  "/",
  requireAuth,
  requireRole("professor"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { title, content, category, targetGroup } = req.body as {
        title?: string;
        content?: string;
        category?: string;
        targetGroup?: string;
      };

      if (!title || !content || !category || !targetGroup) {
        res.status(400).json({
          error: "Missing required fields: title, content, category, targetGroup",
        });
        return;
      }

      // Hash the announcement content for on-chain integrity proof
      const contentHash = sha256ToBytes32(
        JSON.stringify({ title, content, category, targetGroup }),
      );

      const txHash = await publishAnnouncement(contentHash, category, targetGroup);

      // Index full text for RAG retrieval
      const count = await getAnnouncementCount();
      const idStr = count.toString();

      // Cache content for GET route
      contentCache.set(idStr, { title, content });

      await indexContent(
        `${title}\n\n${content}`,
        {
          type: "announcement",
          sourceId: count,
          targetGroup,
          category,
          timestamp: Date.now(),
        },
        `announcement-${idStr}`,
      );

      res.status(201).json({
        id: idStr,
        txHash,
        contentHash,
        message: "Announcement published and indexed",
      });
    } catch (err) {
      console.error("[Announcements] POST error:", err);
      res.status(500).json({ error: "Failed to publish announcement" });
    }
  },
);

export default router;
