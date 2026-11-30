import fs from 'node:fs';
import path from 'node:path';
import type { SchoolDatabase } from '../src/domain/types';
import { createSeedDatabase } from './seed';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'school-erp.json');
const SCHEMA_VERSION = 1;

interface PersistedEnvelope {
  version: number;
  data: SchoolDatabase;
}

let dbCache: SchoolDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveToDisk(db: SchoolDatabase): void {
  ensureDataDir();
  const envelope: PersistedEnvelope = { version: SCHEMA_VERSION, data: db };
  const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(envelope, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function getDb(): SchoolDatabase {
  if (dbCache) return dbCache;
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedEnvelope;
      if (parsed && parsed.version === SCHEMA_VERSION && parsed.data?.users?.length) {
        dbCache = parsed.data;
        return dbCache;
      }
    } catch {
      // Corrupted file: fall back to clean deterministic seed
    }
  }
  dbCache = createSeedDatabase();
  saveToDisk(dbCache);
  return dbCache;
}

export function runTransaction<T>(mutator: (db: SchoolDatabase) => T): T {
  const current = getDb();
  const workingCopy = structuredClone(current);
  const result = mutator(workingCopy);
  dbCache = workingCopy;
  saveToDisk(workingCopy);
  return result;
}

export function resetDatabase(): SchoolDatabase {
  const fresh = createSeedDatabase();
  dbCache = fresh;
  saveToDisk(fresh);
  return fresh;
}

export function nextId<T extends { id: number }>(rows: T[]): number {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}
