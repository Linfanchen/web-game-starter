# ADR 0017: Separate asynchronous save storage

Accepted for V1.4. Keep LocalSaveStore compatible; add IndexedDbSaveStore with an asynchronous contract. Compare revisions and write in one transaction, resolve only after commit, reject schema downgrade. Do not expose IndexedDB to game rules. Browser integration tests and cloud save are separate acceptance milestones.
