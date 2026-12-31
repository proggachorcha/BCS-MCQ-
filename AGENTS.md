# AGENTS.md

Permanent rules for this repository. Follow these strictly in every future change:

1. **Preserve the Cloudflare Worker backend and routes**: Do not break or remove `https://pragyacharcha-ai.nafitheqa.workers.dev` or its `/api/ai/*`, `/api/github/games/*`, and `/api/github/pdfs/*` routes.
2. **Preserve authentication and purchase security**: Do not break Firebase login, `firestore.rules`, or purchase/access verification checks.
3. **Never expose secrets in frontend code**: Never put API keys, tokens, or secrets in client-side code (`src/`, `public/`, or any browser bundle). Keep all secrets server-side in environment variables / Secrets.
4. **Minimal scoped changes**: Change only what the user explicitly asks for. Do not refactor, remove, or modify unrelated working code.
