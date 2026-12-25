# minerva-pilot-sandbox

Non-production TypeScript/Node 22 pilot sandbox repository for testing the **Minerva** AI-native SDLC Software Factory end-to-end (git worktrees, hardened sandbox verification, Gate 1/2 approvals, and Draft PR generation).

## Endpoints
- `GET /health` — service health check
- `GET /api/orders` — sample rate-limited orders endpoint

## Local Verification
```bash
npm install
npm run typecheck && npm run build && npm test
```
