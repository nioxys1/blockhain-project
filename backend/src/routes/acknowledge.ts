/**
 * POST /api/acknowledge/:id
 *
 * The student signs the acknowledgment transaction via MetaMask in the browser.
 * The frontend sends the signed raw transaction (or calls directly via MetaMask).
 *
 * This backend endpoint is used as a lightweight proxy / confirmation record.
 * The actual AcknowledgmentLog.acknowledge() call is made from the frontend
 * using MetaMask as the signer — which creates the non-repudiable on-chain proof.
 *
 * This route verifies auth and returns the ABI-encoded call data the frontend
 * should use to build the MetaMask transaction.
 */

import { Router, Request, Response } from "express";
import { encodeFunctionData } from "viem";
import { requireAuth, requireRole } from "../middleware/auth";
import {
  ACKNOWLEDGMENT_LOG_ADDRESS,
  AcknowledgmentLogAbi,
  RoleManagerAbi,
  ROLE_MANAGER_ADDRESS,
} from "../config/contracts";
import { getAcknowledgmentStatus, publicClient, getAnnouncement } from "../services/blockchain";

const router = Router();

// POST /api/acknowledge/:id — return calldata for the frontend to sign
router.post(
  "/:id",
  requireAuth,
  requireRole("student"),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const announcementId = BigInt(String(req.params.id));
      const user = req.user!;

      const { acknowledged } = await getAcknowledgmentStatus(
        announcementId,
        user.address,
      );

      if (acknowledged) {
        res.status(409).json({
          error: "You have already acknowledged this announcement",
          acknowledged: true,
        });
        return;
      }

      // Build calldata for the frontend to send via MetaMask
      const calldata = encodeFunctionData({
        abi: AcknowledgmentLogAbi,
        functionName: "acknowledge",
        args: [announcementId],
      });

      res.json({
        to: ACKNOWLEDGMENT_LOG_ADDRESS,
        data: calldata,
        message: "Send this transaction via your MetaMask wallet",
      });
    } catch (err) {
      console.error("[Acknowledge] POST error:", err);
      res.status(500).json({ error: "Failed to prepare acknowledgment" });
    }
  },
);

// GET /api/acknowledge/:id/status — acknowledgment status for the announcement
// For professors: returns list of student statuses
// For students: returns own status
router.get(
  "/:id/status",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const announcementId = BigInt(String(req.params.id));
      const user = req.user!;

      if (user.role === "professor") {
        // Fetch all Acknowledged events for this announcement from on-chain logs
        const logs = await publicClient.getLogs({
          address: ACKNOWLEDGMENT_LOG_ADDRESS,
          fromBlock: 0n,
          toBlock: "latest",
        });

        // Parse student addresses from Acknowledged events (topic[1] = announcementId, topic[2] = student)
        const ackStudents: Array<{ address: string; group: string; acknowledged: boolean; timestamp: string }> = [];
        for (const log of logs) {
          // Acknowledged event: indexed announcementId, indexed student, timestamp
          if (log.topics.length >= 3) {
            const eventAnnId = BigInt(log.topics[1] ?? "0");
            if (eventAnnId !== announcementId) continue;
            const studentAddr = ("0x" + (log.topics[2] ?? "").slice(26)) as `0x${string}`;
            const status = await getAcknowledgmentStatus(announcementId, studentAddr);
            let group = "";
            try {
              group = (await publicClient.readContract({
                address: ROLE_MANAGER_ADDRESS,
                abi: RoleManagerAbi,
                functionName: "getGroup",
                args: [studentAddr],
              })) as string;
            } catch {}
            ackStudents.push({
              address: studentAddr,
              group,
              acknowledged: status.acknowledged,
              timestamp: status.timestamp.toString(),
            });
          }
        }

        res.json({
          announcementId: announcementId.toString(),
          acknowledgments: ackStudents,
        });
      } else {
        // Student: own status only
        const status = await getAcknowledgmentStatus(
          announcementId,
          user.address,
        );

        res.json({
          announcementId: announcementId.toString(),
          acknowledgments: [{
            address: user.address,
            group: user.group,
            acknowledged: status.acknowledged,
            timestamp: status.timestamp.toString(),
          }],
        });
      }
    } catch (err) {
      console.error("[Acknowledge Status] GET error:", err);
      res.status(500).json({ error: "Failed to check acknowledgment status" });
    }
  },
);

export default router;
