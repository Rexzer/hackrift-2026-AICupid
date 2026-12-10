# Tech

## Stack

- Front end: React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript 7. Code in `web/`.
- API: Express 5 run with `tsx`, zod 4 validation. Code in `server/`; shared types and logic in `shared/`.
- AI: Gemini (`@google/genai`, default model `gemini-3.8-flash`) or Claude (`@anthropic-ai/sdk`), chosen in `server/llm.ts`. With no key the app runs in demo mode with scripted replies.
- Voice: browser Web Speech API. Recognition in `en-SG` (`useRecognizer()` today; `useHandsFree()` to add). Speech output via `speechSynthesis` (`speak()`, prefers the Singapore voices in Edge).
- Avatars: a still JPG per avatar in `web/public/stand-ins/avatars/<id>/still.jpg`, plus optional looping H.264 clips `{talk,listen}.mp4`. See `.kiro/specs/avatars/`.
- Map: Leaflet with OneMap tiles (`web/src/components/SpotMap.tsx`).
- Deploy: Vercel, prebuilt by `scripts/build-vercel.mjs` (`npm run deploy`).

## Commands (Windows)

PowerShell may block npm scripts ("running scripts is disabled"). Use Command Prompt, or type `npm.cmd` instead of `npm`.

```
npm install
npm run dev              # web on http://localhost:5173, API on :8787
npm run build            # type check + Vite build: must pass after every change
npm run killtest:coach   # coach kill test: must stay 10/10
npm run typecheck
```

## Environment (`.env`, never committed)

```
GEMINI_API_KEY=...        # free key from Google AI Studio
# ANTHROPIC_API_KEY=...   # alternative; Claude wins if both are set
# AI_PROVIDER=gemini      # force a provider
# AI_MODE=demo            # force scripted demo replies
```

Free Gemini tier: Flash models only, small per-minute and daily caps (check AI Studio). One 5-minute practice is about 17 requests. Free-tier prompts may be used by Google, so use sample data only.

## Conventions

- Styling: Style A · Afterglow. Use only the tokens in `web/src/index.css` (`bg-card`, `text-muted`, `bg-lilac`, `text-mint`, `bg-lilac/12` ...) and the `ag-*` helper classes (`ag-btn`, `ag-switch`, `ag-up`, `ag-glow`, `ag-gradient`, `ag-frost`, `ag-link`, `ag-more`). No hard-coded colours in components.
- Font: Inter Tight (Google Fonts link in `web/index.html`).
- Icons: simple stroke SVGs in `web/src/components/ui.tsx`. Never emoji.
- Accessibility: real buttons and links, `aria-label` on icon-only buttons, text contrast at least 4.5:1, respect `prefers-reduced-motion`.
- Copy: plain, warm, short. No em dashes.
- Consent: anything about a profile that reaches the AI or the brief must go through `sharedView()` in `shared/consent.ts`.
- Keep demo mode working without any key.
- Do not commit or push unless the user asks.
