@AGENTS.md

# MetArenaStats

League of Legends Arena stats site: https://metarenastats.tblabs.dev (Vercel; `metarenastats.vercel.app` is not the public URL). Public repo, featured on tblabs.dev/work/metarenastats.

## Status: archived since 3 December 2026
- The site is a static showcase frozen at patch 16.23: `MAR_FROZEN=1` is set on Vercel, and pages read `data/frozen/` instead of Supabase.
- The crawler and the hourly jobs are off (both GitHub workflows disabled). Do not turn them back on unless asked.
- It must stay online: any change has to keep the build and the deploy green, on desktop and mobile.
- To revive it: unset `MAR_FROZEN`, restore the Supabase env vars, re-enable both workflows.
- Technical reference: `README.md` and `docs/data-pipeline.md`.
