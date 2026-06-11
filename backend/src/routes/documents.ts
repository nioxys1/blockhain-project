/**
 * POST /api/document
 *
 * Professor uploads a file:
 * 1. Multer stores the file in memory.
 * 2. SHA-256 hash of raw bytes is computed.
 * 3. Hash + metadata registered on-chain via DocumentRegistry.
 * 4. File text extracted and indexed in vector store for RAG.
 */

import { Router, Request, Response } from "express";
import multer from "multer";
import { createHash } from "crypto";
import { requireAuth, requireRole } from "../middleware/auth";
import { registerDocument, getDocumentCount } from "../services/blockchain";
import { indexContent } from "../services/vector-store";

const router = Router();

// Store uploaded files in memory (max 20MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

// POST /api/document — professor uploads document
router.post(
  "/",
  requireAuth,
  requireRole("professor"),
  upload.single("file"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const file = req.file;
      const { targetGroup } = req.body as { targetGroup?: string };

      if (!file) {
        res.status(400).json({ error: "No file uploaded" });
        return;
      }
      if (!targetGroup) {
        res.status(400).json({ error: "Missing required field: targetGroup" });
        return;
      }

      // Compute SHA-256 of the raw file bytes
      const hash = createHash("sha256").update(file.buffer).digest("hex");
      const fileHashBytes32 = `0x${hash}` as `0x${string}`;

      const txHash = await registerDocument(
        fileHashBytes32,
        file.originalname,
        targetGroup,
      );

      // Extract text for RAG — best-effort UTF-8 decode (works for plain text files)
      // For PDF/DOCX parsing, integrate pdf-parse or similar library
      const textContent = file.buffer.toString("utf-8").replace(/\0/g, " ");

      await indexContent(
        textContent,
        {
          type: "document",
          sourceId: fileHashBytes32,
          targetGroup,
          fileName: file.originalname,
          timestamp: Date.now(),
        },
        `doc-${hash.slice(0, 8)}`,
      );

      const docCount = await getDocumentCount();

      res.status(201).json({
        id: docCount.toString(),
        txHash,
        fileHash: fileHashBytes32,
        fileName: file.originalname,
        message: "Document registered on-chain and indexed for RAG",
      });
    } catch (err) {
      console.error("[Documents] POST error:", err);
      res.status(500).json({ error: "Failed to register document" });
    }
  },
);

export default router;
