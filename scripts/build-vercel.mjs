// Builds .vercel/output in Vercel's Build Output API format (v3), so the deploy uploads exactly
// what was built and tested here:
//   static/                        the web app (from `vite build` → dist/)
//   functions/api.func/            one Node function serving every /api/* route
//     server/index.mjs             the Express app (server/app.ts) bundled with its packages
//     data/                        sample matches, sample "me" and date spots (never data/private)
//
// We bundle with esbuild instead of letting Vercel compile api/*.ts, because TypeScript 7 no
// longer ships the JavaScript compiler API that Vercel's TypeScript step uses.
// Run with `npm run build:vercel` (it runs `npm run build` first).
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, ".vercel/output");
const FUNC = path.join(OUT, "functions/api.func");
const DIST = path.join(ROOT, "dist");

if (!existsSync(path.join(DIST, "index.html"))) {
  console.error("dist/ is missing: run `npm run build` first.");
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(FUNC, { recursive: true });

// 1. Static web app.
cpSync(DIST, path.join(OUT, "static"), { recursive: true });

// 2. API function: one ESM bundle. The banner gives bundled CommonJS packages (Express) a real
//    `require` for Node built-ins, which ESM output does not have by default.
await build({
  entryPoints: [path.join(ROOT, "server/app.ts")],
  outfile: path.join(FUNC, "server/index.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "warning",
});

// 3. Data the API reads at runtime. server/app.ts resolves it from the bundle's parent folder.
//    data/private/ is deliberately never copied.
const DATA = ["data/sample-profiles", "data/sample-me.json", "data/date-spots.json", "data/open-data-spots.json"];
for (const rel of DATA) cpSync(path.join(ROOT, rel), path.join(FUNC, rel), { recursive: true });

writeFileSync(
  path.join(FUNC, ".vc-config.json"),
  JSON.stringify(
    {
      runtime: "nodejs22.x",
      handler: "server/index.mjs",
      launcherType: "Nodejs",
      shouldAddHelpers: false, // Express parses bodies itself
      maxDuration: 60,
    },
    null,
    2,
  ),
);

// 4. Routing: real files first (the web app), then every /api request to the function.
//    The function still sees the original path (e.g. /api/chat), so Express routes it.
writeFileSync(
  path.join(OUT, "config.json"),
  JSON.stringify({ version: 3, routes: [{ handle: "filesystem" }, { src: "^/api(?:/.*)?$", dest: "/api" }] }, null, 2),
);

console.log("Built .vercel/output (static web app + api function).");
