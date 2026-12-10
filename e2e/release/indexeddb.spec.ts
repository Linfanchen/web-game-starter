import { expect, test } from '@playwright/test';

test('IndexedDB serializes competing revisions from two tabs and preserves newer saves', async ({
  context,
}) => {
  const pages = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all(pages.map((page) => page.goto('http://127.0.0.1:4181/')));
  const fixture = '/src/browser-fixture.ts';
  const first = pages[0]!;
  await first.evaluate(async (url) => {
    const { IndexedDbSaveStore } = await import(url);
    const store = await IndexedDbSaveStore.open('save-contract');
    try {
      await store.save('run', 'initial', 2, 0);
    } finally {
      store.close();
    }
  }, fixture);

  const results = await Promise.all(
    pages.map((page, tab) =>
      page.evaluate(
        async ({ url, tab }) => {
          const { IndexedDbSaveStore } = await import(url);
          const store = await IndexedDbSaveStore.open('save-contract');
          try {
            return { revision: await store.save('run', `tab-${tab}`, 2, 1), tab };
          } catch (error) {
            return {
              code: Reflect.get(error as object, 'code'),
              actualRevision: Reflect.get(error as object, 'actualRevision'),
            };
          } finally {
            store.close();
          }
        },
        { url: fixture, tab },
      ),
    ),
  );
  const winner = results.find((result) => result.revision === 2);
  expect(winner).toBeDefined();
  expect(results).toContainEqual({ code: 'SAVE_REVISION_CONFLICT', actualRevision: 2 });

  const observed = await first.evaluate(async (url) => {
    const { IndexedDbSaveStore } = await import(url);
    const store = await IndexedDbSaveStore.open('save-contract');
    const code = (error: unknown) => Reflect.get(error as object, 'code');
    try {
      return {
        missing: (await store.inspect('missing', 2)).status,
        newer: (await store.inspect('run', 1)).status,
        readError: await store.load('run', 1).catch(code),
        writeError: await store.save('run', 'older', 1, 1).catch(code),
        migrationRequired: (await store.inspect('run', 3)).status,
        migrated: await store.inspect('run', 3, (data: unknown) => ({ migrated: data })),
        current: await store.read('run'),
      };
    } finally {
      store.close();
    }
  }, fixture);
  expect(observed).toMatchObject({
    missing: 'missing',
    newer: 'newer-schema',
    readError: 'SAVE_SCHEMA_NEWER',
    writeError: 'SAVE_SCHEMA_NEWER',
    migrationRequired: 'migration-required',
    migrated: { status: 'ready', data: { migrated: `tab-${winner!.tab}` }, revision: 2 },
    current: { revision: 2, schemaVersion: 2, data: `tab-${winner!.tab}` },
  });
});

test('IndexedDB distinguishes a malformed envelope and preserves it on save', async ({ page }) => {
  await page.goto('http://127.0.0.1:4181/');
  const result = await page.evaluate(async () => {
    const url = '/src/browser-fixture.ts';
    const { IndexedDbSaveStore } = await import(url);
    const name = 'save-corruption';
    const store = await IndexedDbSaveStore.open(name);
    try {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('saves', 'readwrite');
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error);
          };
          tx.objectStore('saves').put({ key: 'run', schemaVersion: 2, revision: 'bad' });
        };
      });
      const status = (await store.inspect('run', 2)).status;
      const saveError = await store
        .save('run', { score: 42 }, 2)
        .catch((error: unknown) => Reflect.get(error as object, 'code'));
      const preserved = (await store.inspect('run', 2)).status;
      return { status, saveError, preserved };
    } finally {
      store.close();
    }
  });
  expect(result).toEqual({
    status: 'invalid',
    saveError: 'SAVE_RECORD_INVALID',
    preserved: 'invalid',
  });
});
