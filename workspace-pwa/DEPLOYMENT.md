# Deployment and rollback

Use the existing AppDeploy frontend+backend app with html-static and Vite 8. Read current source before editing. Compare with Git. Check deployment access and free balance. Stop on quota or payment prompts. Run tests and scan for private data. Deploy changed runtime sources only, using a diff for Vite configuration. Never upload local QA files, a private import, credentials, node_modules or dist. Re-read the stored snapshot, inspect the live login and launcher assets, then check owner functionality without seeding.

## Recovery

1. Stop editing and download the latest owner JSON in Settings if possible. Note the revision.
2. Before any schema 2 write, restore snapshot 1797038718337 via AppDeploy versions if necessary. Verify login, revision and records.
3. After schema 2 writes, prefer the schema-compatible 1797040715684 for UI regressions or a forward fix. Do not save new data through a schema 1 backend. Code rollback does not roll back data.
4. To recover records use Settings, a previous revision or JSON, review additions and conflicts and obtain owner confirmation. Later records remain. Archive unwanted extras individually. Verify linked records, totals and messages before resuming.
