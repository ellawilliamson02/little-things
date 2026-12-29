# Little Things
A single-owner, offline-capable personal planner. React, Vite, Supabase, Vercel. All illustrations are original SVG. Fonts are bundled from Fontsource.

## Develop
Use Node 22 or 24 and npm ci, then npm run dev. The only public configuration is the isolated project URL and Supabase browser publishable key in src/public-config.js. No user login, invitation or privileged key belongs in the repository.

## Run QA
Build with npm run build. Serve that build with npm run preview -- --host 127.0.0.1 --port 4367. In a second terminal use npm test. Tests use a disposable browser profile with intercepted Supabase requests. Set CHROME_PATH for a local Chrome executable outside Linux. Screenshots go to SHOTS or /tmp.

## Deployment
Import this repository as a new Vite app on Vercel. Build command npm run build, output dist. The existing dedicated Supabase backend is provisioned. Do not reapply schema.sql. For an independent installation only, use a new empty project, apply supabase/schema.sql, insert a single lowercase owner email into planner_private.invite, and deploy supabase/activate.ts as function activate with JWT verification disabled. The function authenticates initial setup with the unguessable, single-use invitation plus the matching address. Deliver the code privately. The trigger pins the owner account UUID and invalidates the invite in one transaction. After activation use email and password. Account recovery requires the project administrator to verify identity and arrange a Supabase password reset with suitable email delivery. No public self-enrollment.

## Data
Task and preference changes are journaled per account on the device. Each server batch is applied atomically once, merging JSON fields. The last synchronized change to the same field wins. Subtask and category lists are single fields. Refresh occurs at focus, reconnect and on a 25-second interval. Offline use requires a prior sign-in and cached app on a trusted device. Avoid clearing website data while pending. Sign-out clears the local copy. Export includes trash. Dates use local calendar days. Recurrence creates the next outstanding occurrence on completion and skips elapsed intervals. Swiping right toggles completion, left moves to Trash. Use N to capture, / to find, Enter to edit a focused title, and Space to complete it.

## Private Social
Sign in as an enrolled planner owner and open `#/social`, `#/social/insights` or `#/social/posts`. Social uses the existing membership check. Check migration history before applying SQL. The existing [Studio storage contract](STUDIO.md) remains the prerequisite for [Social](SOCIAL.md). The Social page requests Metricool rows and the shared idea board. Analytics are excluded from offline planner storage. Keep data exports, login files and keys outside this repository.

## Saved Ideas and Projects

Saved Ideas replays human Saved and Unsaved events by revision, including legacy approved records. Workflow changes do not unheart an idea. The Social learning response reports creative preferences under prefer, independently of post outcomes. Skipped ideas remain excluded from recommendations. Deploy the Social API alongside the UI for the updated learning response.

Projects at #/projects use the deployed shared planner's existing apply_changes and planner_items policies. The original single-owner schema.sql does not set up that shared account mapping. Do not reapply it. Non-task records have key and kind instead of id. Tasks keep their original id and reference a project by project. Removing a project keeps its tasks. Compressed WebP previews share the planner's browser storage quota. Use the pinboard for inspiration and keep original files separately.

Run node tests/social.mjs and node tests/mcp.mjs alongside the browser checks above. Browser tests intercept Supabase. A signed-in preview uses the existing live workspace.
