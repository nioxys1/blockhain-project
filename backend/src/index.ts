import "dotenv/config";
import express from "express";
import cors from "cors";

import announcementsRouter from "./routes/announcements";
import documentsRouter from "./routes/documents";
import chatRouter from "./routes/chat";
import acknowledgeRouter from "./routes/acknowledge";
import verifyRouter from "./routes/verify";

const app = express();
const PORT = process.env.PORT ?? 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use("/api/announcements", announcementsRouter);
app.use("/api/announcement", announcementsRouter); // singular alias per spec
app.use("/api/document", documentsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/acknowledge", acknowledgeRouter);
app.use("/api/verify", verifyRouter);

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`[Backend] Listening on http://localhost:${PORT}`);
});

export default app;
