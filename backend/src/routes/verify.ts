/**
 * GET /api/verify?hash=0x…
 *
 * Verifies a file or announcement hash against all on-chain records.
 * Scans both DocumentRegistry and AnnouncementLog for a matching hash.
 * This endpoint is public — no auth required.
 */

import { Router, Request, Response } from "express";
import { isHex } from "viem";
import {
  getAnnouncementCount,
  verifyAnnouncement,
  getDocumentCount,
  verifyDocumentById,
  getDocumentById,
  getAnnouncement,
} from "../services/blockchain";

const router = Router();

router.get("/", async (req: Request, res: Response): Promise<void> => {
  try {
    const hashParam = req.query.hash as string | undefined;

    if (!hashParam) {
      res.status(400).json({
        error: "Missing query parameter: hash (hex SHA-256, e.g. 0x...)",
      });
      return;
    }

    if (!isHex(hashParam) || hashParam.length !== 66) {
      res.status(400).json({
        error: "Invalid hash — expected 32-byte hex string (0x + 64 hex chars)",
      });
      return;
    }

    const fileHash = hashParam as `0x${string}`;

    // Search DocumentRegistry first
    const docCount = await getDocumentCount();
    for (let i = 1n; i <= docCount; i++) {
      const match = await verifyDocumentById(i, fileHash);
      if (match) {
        const doc = await getDocumentById(i);
        res.json({
          found: true,
          type: "document",
          id: i.toString(),
          fileName: doc.fileName,
          targetGroup: doc.targetGroup,
          publisher: doc.publisher,
          timestamp: doc.timestamp.toString(),
        });
        return;
      }
    }

    // Search AnnouncementLog
    const annCount = await getAnnouncementCount();
    for (let i = 1n; i <= annCount; i++) {
      const match = await verifyAnnouncement(i, fileHash);
      if (match) {
        const ann = await getAnnouncement(i);
        res.json({
          found: true,
          type: "announcement",
          id: i.toString(),
          category: ann.category,
          targetGroup: ann.targetGroup,
          publisher: ann.publisher,
          timestamp: ann.timestamp.toString(),
        });
        return;
      }
    }

    res.json({ found: false });
  } catch (err) {
    console.error("[Verify] GET error:", err);
    res.status(500).json({ error: "Failed to verify hash" });
  }
});

// GET /api/verify/:id — verify a specific announcement by ID + hash
router.get("/:id", async (req: Request, res: Response): Promise<void> => {
  try {
    const id = BigInt(String(req.params.id));
    const hashParam = req.query.hash as string | undefined;

    if (!hashParam || !isHex(hashParam) || hashParam.length !== 66) {
      res.status(400).json({
        error: "Missing or invalid query parameter: hash (0x + 64 hex chars)",
      });
      return;
    }

    const contentHash = hashParam as `0x${string}`;
    const isValid = await verifyAnnouncement(id, contentHash);
    const ann = await getAnnouncement(id);

    res.json({
      found: isValid,
      id: id.toString(),
      type: "announcement",
      verified: isValid,
      onChainHash: ann.contentHash,
      providedHash: contentHash,
      category: ann.category,
      targetGroup: ann.targetGroup,
      publisher: ann.publisher,
      timestamp: ann.timestamp.toString(),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("AnnouncementNotFound")) {
      res.status(404).json({ error: "Announcement not found" });
    } else {
      console.error("[Verify] GET /:id error:", err);
      res.status(500).json({ error: "Failed to verify announcement" });
    }
  }
});

export default router;

