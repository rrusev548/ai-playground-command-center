# AI WORKSPACE — Command Center

Mobile-first owner-only PWA. Deployed with AppDeploy (frontend + backend). This is a separate application source snapshot, not a replacement for the existing repository root. The AppDeploy runtime provides `@appdeploy/client` and `@appdeploy/sdk`; use its deployment workflow for production builds. Protected routes use verified owner role and per-user database keys. Projects, tasks, agents, file bookmarks and finances are stored in the app database; Google Drive links and JSON backups are managed manually. No personal data, credentials, or initial workspace import file are committed. Import the private JSON from Google Drive only after signing in as the owner. Automated browser test scenarios are in `tests/tests.json`; live owner acceptance must be performed separately.

Source snapshot: 1797038718337
