// Local runner: the API plus, after `npm run build`, the built web app from dist/.
// On Vercel this file is not used: api/index.ts serves the API and Vercel serves dist/.
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import app, { ROOT } from "./app.js";
import { aiMode, personaModel } from "./llm.js";

const PORT = Number(process.env.PORT) || 8787;

const dist = path.join(ROOT, "dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.use((req, res, next) => (req.method === "GET" && !req.path.startsWith("/api") ? res.sendFile(path.join(dist, "index.html")) : next()));
}

// Express 5 passes listen errors (e.g. port already in use) to this callback.
app.listen(PORT, (err?: Error) => {
  if (err) {
    console.error(`Could not start on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(`AICupid API on http://localhost:${PORT}  (AI mode: ${aiMode()}, model: ${personaModel()})`);
});
