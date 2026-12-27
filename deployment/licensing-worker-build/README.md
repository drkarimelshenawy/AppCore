# Guarded AppCore licensing deployment

Cloudflare Workers Builds only: production branch `feat/appcore-licensing`, root `deployment/licensing-worker-build`, optional build command empty, deploy command `npm run deploy`, preview builds disabled. The deployment script verifies source and the exact production Worker before promotion, preserves existing bindings and secrets, and never writes license records. Do not run `wrangler deploy` on this identity marker.
