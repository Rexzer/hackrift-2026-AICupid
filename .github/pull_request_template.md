## What this changes

<!-- One or two sentences. -->

## Checklist

- [ ] `npm run typecheck` passes
- [ ] `npm test` passes
- [ ] If anything in `server/v2/safety.ts`, `guards.ts`, `partner.ts` or the turn pipeline changed: `npm run eval:safety` was run, `docs/safety-eval.md` is updated in this PR, and no row got worse
- [ ] New safety rules have both kinds of test: lines that must be caught and ordinary lines that must still pass
- [ ] No keys, `.env` or `data/private/` files in the diff
- [ ] Only invented names and details in tests, samples and screenshots
