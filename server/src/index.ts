import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import "./db.js";
import { seedIfEmpty } from "./seed.js";
import { authenticate } from "./auth.js";
import { authRouter } from "./routes/auth.js";
import { usersRouter } from "./routes/users.js";
import { rfpsRouter } from "./routes/rfps.js";
import { vendorsRouter } from "./routes/vendors.js";
import { scoresRouter } from "./routes/scores.js";
import { resultsRouter } from "./routes/results.js";
import { templatesRouter } from "./routes/templates.js";
import { auditRouter } from "./routes/audit.js";

seedIfEmpty();

const app = express();
app.use(
  cors({
    origin: (process.env.CLIENT_ORIGIN || "http://localhost:5173").split(","),
    credentials: true,
  })
);
app.use(express.json({ limit: "5mb" }));
app.use(cookieParser());
app.use(authenticate); // resolves req.user when a valid token is present

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/templates", templatesRouter);
app.use("/api/rfps", rfpsRouter);
// The remaining routers declare full paths under /api.
app.use("/api", vendorsRouter);
app.use("/api", scoresRouter);
app.use("/api", resultsRouter);
app.use("/api", auditRouter);

// In production, serve the built React app from the same origin so the whole
// platform runs as a single process on one port (no separate dev server, no CORS).
const clientDist = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "client", "dist");
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(join(clientDist, "index.html"));
  });
  console.log("Serving production client build.");
}

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err);
    if (res.headersSent) return;
    res.status(500).json({ error: "Internal server error" });
  }
);

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, () => {
  console.log(`UOB RFP Evaluation API listening on http://localhost:${PORT}`);
});
