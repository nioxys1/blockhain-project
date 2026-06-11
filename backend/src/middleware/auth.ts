/**
 * Auth middleware — wallet-based stateless authentication.
 *
 * The frontend signs a deterministic message with MetaMask and sends:
 *   - Header `x-wallet-address`: the claimed address
 *   - Header `x-wallet-signature`: the signature over the nonce message
 *   - Header `x-wallet-nonce`: the nonce that was signed
 *
 * The backend:
 *   1. Verifies the signature with viem's `verifyMessage`.
 *   2. Looks up the role and group from the RoleManager contract.
 *   3. Attaches `req.user` for downstream route handlers.
 */

import { Request, Response, NextFunction } from "express";
import { verifyMessage, isAddress } from "viem";
import { getRole, getGroup } from "../services/blockchain";

declare global {
  namespace Express {
    interface Request {
      user?: {
        address: `0x${string}`;
        role: string;
        group: string;
      };
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const address = req.headers["x-wallet-address"] as string | undefined;
    const signature = req.headers["x-wallet-signature"] as string | undefined;
    const nonce = req.headers["x-wallet-nonce"] as string | undefined;

    if (!address || !signature || !nonce) {
      res.status(401).json({
        error: "Missing authentication headers (x-wallet-address, x-wallet-signature, x-wallet-nonce)",
      });
      return;
    }

    if (!isAddress(address)) {
      res.status(401).json({ error: "Invalid wallet address format" });
      return;
    }

    const walletAddress = address as `0x${string}`;
    const sig = signature as `0x${string}`;

    // Verify the signature — the frontend signs "AcademicAssistant-auth:<nonce>"
    const message = `AcademicAssistant-auth:${nonce}`;
    const valid = await verifyMessage({
      address: walletAddress,
      message,
      signature: sig,
    });

    if (!valid) {
      res.status(401).json({ error: "Invalid wallet signature" });
      return;
    }

    // Look up role and group on-chain
    const role = await getRole(walletAddress);
    const group = await getGroup(walletAddress);

    req.user = { address: walletAddress, role, group };
    next();
  } catch (err) {
    console.error("[Auth] Error:", err);
    res.status(500).json({ error: "Authentication failed" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(" or ")}`,
      });
      return;
    }
    next();
  };
}
