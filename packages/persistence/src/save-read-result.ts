import { SaveSchemaVersionError, type SaveMigratorPort } from '@wgs/contracts';

export type SaveReadResult<T> =
  | { readonly status: 'ready'; readonly data: T; readonly revision: number | undefined }
  | { readonly status: 'missing' | 'invalid' | 'migration-required' }
  | { readonly status: 'newer-schema'; readonly error: SaveSchemaVersionError };

interface ReadableEnvelope {
  readonly schemaVersion: number;
  readonly revision?: number;
  readonly data: unknown;
}

export function decodeSave<T>(
  key: string,
  envelope: ReadableEnvelope,
  version: number,
  migrate?: SaveMigratorPort<T>,
): SaveReadResult<T> {
  const { data, schemaVersion, revision } = envelope;
  if (schemaVersion > version)
    return {
      status: 'newer-schema',
      error: new SaveSchemaVersionError(key, schemaVersion, version),
    };
  if (schemaVersion === version) return { status: 'ready', data: data as T, revision };
  if (!migrate) return { status: 'migration-required' };
  try {
    const migrated = migrate(data, schemaVersion);
    return migrated == null ? { status: 'invalid' } : { status: 'ready', data: migrated, revision };
  } catch {
    return { status: 'invalid' };
  }
}

export function readSaveData<T>(result: SaveReadResult<T>): T | null {
  if (result.status === 'newer-schema') throw result.error;
  return result.status === 'ready' ? result.data : null;
}
