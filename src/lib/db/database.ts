/**
 * SQLite storage layer (expo-sqlite, synchronous API).
 *
 * Schema follows the data model:
 *   WorkoutSession { id, date, notes }
 *   SetEntry { id, sessionId, exerciseId, reps, weight, unit, setIndex,
 *              rawTranscript, createdAt }
 *   Exercise { id, name, aliases[], muscleGroup, bodyweight }
 */

import * as SQLite from 'expo-sqlite';
import type { ExerciseDef, WeightUnit } from '../parser/types';
import { EXERCISE_SEED } from '../data/exerciseSeed';

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD
  notes: string | null;
}

export interface SetEntry {
  id: string;
  sessionId: string;
  exerciseId: string;
  reps: number;
  weight: number | null;
  unit: WeightUnit | null;
  setIndex: number;
  rawTranscript: string;
  createdAt: string; // ISO
}

export interface SetEntryWithExercise extends SetEntry {
  exerciseName: string;
  muscleGroup: string;
}

const SCHEMA_VERSION = 2;

let db: SQLite.SQLiteDatabase | null = null;

export function getDb(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('sayrep.db');
    migrate(db);
  }
  return db;
}

function migrate(d: SQLite.SQLiteDatabase) {
  const row = d.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version >= SCHEMA_VERSION) return;

  if (version < 2) {
    d.execSync(`
      CREATE TABLE IF NOT EXISTS weight_logs (
        date TEXT PRIMARY KEY NOT NULL,
        weight_kg REAL NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS checkins (
        date TEXT PRIMARY KEY NOT NULL,
        points INTEGER NOT NULL,
        streak INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }
  if (version >= 1) {
    // v1 → v2 adds only the tables above.
    d.execSync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
    return;
  }

  d.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      aliases TEXT NOT NULL DEFAULT '[]',
      muscle_group TEXT NOT NULL DEFAULT '',
      bodyweight INTEGER NOT NULL DEFAULT 0,
      is_custom INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL,
      date TEXT NOT NULL,
      notes TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
    CREATE TABLE IF NOT EXISTS set_entries (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      exercise_id TEXT NOT NULL REFERENCES exercises(id),
      reps INTEGER NOT NULL,
      weight REAL,
      unit TEXT,
      set_index INTEGER NOT NULL,
      raw_transcript TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sets_session ON set_entries(session_id);
    CREATE INDEX IF NOT EXISTS idx_sets_exercise ON set_entries(exercise_id);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    PRAGMA user_version = ${SCHEMA_VERSION};
  `);

  seedExercises(d);
}

function seedExercises(d: SQLite.SQLiteDatabase) {
  const count = d.getFirstSync<{ c: number }>('SELECT COUNT(*) AS c FROM exercises');
  if ((count?.c ?? 0) > 0) return;
  const stmt = d.prepareSync(
    'INSERT INTO exercises (id, name, aliases, muscle_group, bodyweight) VALUES (?, ?, ?, ?, ?)',
  );
  try {
    d.withTransactionSync(() => {
      for (const ex of EXERCISE_SEED) {
        stmt.executeSync([
          ex.id,
          ex.name,
          JSON.stringify(ex.aliases),
          ex.muscleGroup,
          ex.bodyweight ? 1 : 0,
        ]);
      }
    });
  } finally {
    stmt.finalizeSync();
  }
}

// ———— Exercises ————————————————————————————————————————————————————————

export function getAllExercises(): ExerciseDef[] {
  const rows = getDb().getAllSync<{
    id: string; name: string; aliases: string; muscle_group: string; bodyweight: number;
  }>('SELECT * FROM exercises ORDER BY name');
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    aliases: JSON.parse(r.aliases),
    muscleGroup: r.muscle_group,
    bodyweight: r.bodyweight === 1,
  }));
}

export function addCustomExercise(ex: ExerciseDef) {
  getDb().runSync(
    'INSERT INTO exercises (id, name, aliases, muscle_group, bodyweight, is_custom) VALUES (?, ?, ?, ?, ?, 1)',
    [ex.id, ex.name, JSON.stringify(ex.aliases), ex.muscleGroup, ex.bodyweight ? 1 : 0],
  );
}

// ———— Sessions —————————————————————————————————————————————————————————

// Local calendar date — an ISO/UTC slice would roll sessions over at the
// wrong hour for users east or west of UTC.
const todayStr = () => {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
};

export function getOrCreateTodaySession(): WorkoutSession {
  const d = getDb();
  const date = todayStr();
  const existing = d.getFirstSync<{ id: string; date: string; notes: string | null }>(
    'SELECT * FROM sessions WHERE date = ? LIMIT 1',
    [date],
  );
  if (existing) return { id: existing.id, date: existing.date, notes: existing.notes };
  const id = `session-${Date.now()}`;
  d.runSync('INSERT INTO sessions (id, date, notes) VALUES (?, ?, NULL)', [id, date]);
  return { id, date, notes: null };
}

export function getSessions(limit = 60): WorkoutSession[] {
  return getDb().getAllSync<WorkoutSession>(
    'SELECT id, date, notes FROM sessions ORDER BY date DESC LIMIT ?',
    [limit],
  );
}

// ———— Set entries ——————————————————————————————————————————————————————

export interface SaveSetsInput {
  exerciseId: string;
  /** Per-set reps; length = number of sets being saved. */
  reps: number[];
  weight: number | null;
  unit: WeightUnit | null;
  rawTranscript: string;
}

/** Expand a confirmed ParsedSet into one SetEntry row per set. */
export function saveSets(input: SaveSetsInput): SetEntry[] {
  const d = getDb();
  const session = getOrCreateTodaySession();
  const prev = d.getFirstSync<{ m: number | null }>(
    'SELECT MAX(set_index) AS m FROM set_entries WHERE session_id = ? AND exercise_id = ?',
    [session.id, input.exerciseId],
  );
  let setIndex = (prev?.m ?? 0) + 1;
  const createdAt = new Date().toISOString();
  const saved: SetEntry[] = [];

  d.withTransactionSync(() => {
    for (const reps of input.reps) {
      const id = `set-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      d.runSync(
        `INSERT INTO set_entries
           (id, session_id, exercise_id, reps, weight, unit, set_index, raw_transcript, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, session.id, input.exerciseId, reps, input.weight, input.unit, setIndex, input.rawTranscript, createdAt],
      );
      saved.push({
        id,
        sessionId: session.id,
        exerciseId: input.exerciseId,
        reps,
        weight: input.weight,
        unit: input.unit,
        setIndex,
        rawTranscript: input.rawTranscript,
        createdAt,
      });
      setIndex++;
    }
  });
  return saved;
}

export function getSetsForSession(sessionId: string): SetEntryWithExercise[] {
  return getDb()
    .getAllSync<any>(
      `SELECT s.*, e.name AS exercise_name, e.muscle_group
         FROM set_entries s JOIN exercises e ON e.id = s.exercise_id
        WHERE s.session_id = ?
        ORDER BY s.created_at ASC, s.set_index ASC`,
      [sessionId],
    )
    .map(rowToSet);
}

export function getRecentExerciseIds(limit = 10): string[] {
  return getDb()
    .getAllSync<{ exercise_id: string }>(
      `SELECT exercise_id, MAX(created_at) AS latest
         FROM set_entries GROUP BY exercise_id
        ORDER BY latest DESC LIMIT ?`,
      [limit],
    )
    .map((r) => r.exercise_id);
}

export function getLastSet(): SetEntry | null {
  const r = getDb().getFirstSync<any>(
    'SELECT * FROM set_entries ORDER BY created_at DESC, set_index DESC LIMIT 1',
  );
  return r ? rowToSet(r) : null;
}

export function deleteSet(id: string) {
  getDb().runSync('DELETE FROM set_entries WHERE id = ?', [id]);
}

/** Manual edit of one set's numbers; exercise and position stay put. */
export function updateSet(
  id: string,
  v: { reps: number; weight: number | null; unit: WeightUnit | null },
) {
  getDb().runSync(
    'UPDATE set_entries SET reps = ?, weight = ?, unit = ? WHERE id = ?',
    [v.reps, v.weight, v.unit, id],
  );
}

export type SetWithDate = SetEntryWithExercise & { sessionDate: string };

/** All sets of one exercise, oldest → newest, with the session date. */
export function getSetsForExercise(exerciseId: string, limit = 400): SetWithDate[] {
  return getDb()
    .getAllSync<any>(
      `SELECT s.*, e.name AS exercise_name, e.muscle_group, ses.date AS session_date
         FROM set_entries s
         JOIN exercises e ON e.id = s.exercise_id
         JOIN sessions ses ON ses.id = s.session_id
        WHERE s.exercise_id = ?
        ORDER BY s.created_at ASC, s.set_index ASC
        LIMIT ?`,
      [exerciseId, limit],
    )
    .map((r) => ({ ...rowToSet(r), sessionDate: r.session_date as string }));
}

/** Every set with its session date, oldest → newest — for progress charts. */
export function getAllSets(limit = 4000): SetWithDate[] {
  return getDb()
    .getAllSync<any>(
      `SELECT s.*, e.name AS exercise_name, e.muscle_group, ses.date AS session_date
         FROM set_entries s
         JOIN exercises e ON e.id = s.exercise_id
         JOIN sessions ses ON ses.id = s.session_id
        ORDER BY s.created_at ASC, s.set_index ASC
        LIMIT ?`,
      [limit],
    )
    .map((r) => ({ ...rowToSet(r), sessionDate: r.session_date as string }));
}

/** Distinct session dates that have at least one set — for the calendar. */
export function getWorkoutDates(): Set<string> {
  const rows = getDb().getAllSync<{ date: string }>(
    `SELECT DISTINCT ses.date AS date
       FROM sessions ses JOIN set_entries s ON s.session_id = ses.id`,
  );
  return new Set(rows.map((r) => r.date));
}

function rowToSet(r: any): SetEntryWithExercise {
  return {
    id: r.id,
    sessionId: r.session_id,
    exerciseId: r.exercise_id,
    reps: r.reps,
    weight: r.weight,
    unit: r.unit,
    setIndex: r.set_index,
    rawTranscript: r.raw_transcript,
    createdAt: r.created_at,
    exerciseName: r.exercise_name ?? '',
    muscleGroup: r.muscle_group ?? '',
  };
}

// ———— Settings —————————————————————————————————————————————————————————

export function getSetting(key: string): string | null {
  const r = getDb().getFirstSync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    [key],
  );
  return r?.value ?? null;
}

export function setSetting(key: string, value: string) {
  getDb().runSync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

// ———— Weight log ————————————————————————————————————————————————————————

export interface WeightLog {
  date: string; // YYYY-MM-DD, one entry per day
  weightKg: number;
  createdAt: string;
}

/** Insert or replace today's (or any day's) weight. Stored in kg. */
export function upsertWeight(date: string, weightKg: number) {
  getDb().runSync(
    `INSERT INTO weight_logs (date, weight_kg, created_at) VALUES (?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg, created_at = excluded.created_at`,
    [date, weightKg, new Date().toISOString()],
  );
}

export function getWeights(limit = 60): WeightLog[] {
  return getDb()
    .getAllSync<{ date: string; weight_kg: number; created_at: string }>(
      'SELECT * FROM weight_logs ORDER BY date DESC LIMIT ?',
      [limit],
    )
    .map((r) => ({ date: r.date, weightKg: r.weight_kg, createdAt: r.created_at }));
}

export function getLatestWeight(): WeightLog | null {
  const r = getDb().getFirstSync<{ date: string; weight_kg: number; created_at: string }>(
    'SELECT * FROM weight_logs ORDER BY date DESC LIMIT 1',
  );
  return r ? { date: r.date, weightKg: r.weight_kg, createdAt: r.created_at } : null;
}

// ———— Gym check-ins —————————————————————————————————————————————————————

export interface Checkin {
  date: string;
  points: number;
  streak: number;
  createdAt: string;
}

/** Records a check-in; returns false when that day is already checked in. */
export function insertCheckin(date: string, points: number, streak: number): boolean {
  const res = getDb().runSync(
    'INSERT OR IGNORE INTO checkins (date, points, streak, created_at) VALUES (?, ?, ?, ?)',
    [date, points, streak, new Date().toISOString()],
  );
  return res.changes > 0;
}

export function getCheckins(limit = 120): Checkin[] {
  return getDb()
    .getAllSync<{ date: string; points: number; streak: number; created_at: string }>(
      'SELECT * FROM checkins ORDER BY date DESC LIMIT ?',
      [limit],
    )
    .map((r) => ({ date: r.date, points: r.points, streak: r.streak, createdAt: r.created_at }));
}

export function getTotalPoints(): number {
  const r = getDb().getFirstSync<{ total: number | null }>(
    'SELECT SUM(points) AS total FROM checkins',
  );
  return r?.total ?? 0;
}

// ———— Export ———————————————————————————————————————————————————————————

export function exportAllAsJson(): string {
  const d = getDb();
  const sessions = d.getAllSync<WorkoutSession>('SELECT * FROM sessions ORDER BY date');
  const sets = d.getAllSync<any>('SELECT * FROM set_entries ORDER BY created_at');
  return JSON.stringify({ exportedAt: new Date().toISOString(), sessions, sets }, null, 2);
}

export function exportAllAsCsv(): string {
  const rows = getDb().getAllSync<any>(
    `SELECT se.created_at, s.date, e.name AS exercise, se.set_index, se.reps,
            se.weight, se.unit, se.raw_transcript
       FROM set_entries se
       JOIN sessions s ON s.id = se.session_id
       JOIN exercises e ON e.id = se.exercise_id
      ORDER BY se.created_at`,
  );
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = 'created_at,date,exercise,set_index,reps,weight,unit,raw_transcript';
  return [header, ...rows.map((r) =>
    [r.created_at, r.date, r.exercise, r.set_index, r.reps, r.weight, r.unit, r.raw_transcript]
      .map(esc).join(','),
  )].join('\n');
}

// ———— Full backup / restore —————————————————————————————————————————————

const BACKUP_TABLES = [
  'exercises', 'sessions', 'set_entries', 'settings', 'weight_logs', 'checkins',
] as const;

export interface FullBackup {
  app: string;
  backupVersion: number;
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, any[]>;
}

/** Everything in the database as one JSON document. */
export function exportFullBackup(): string {
  const d = getDb();
  const tables: Record<string, any[]> = {};
  for (const t of BACKUP_TABLES) {
    tables[t] = d.getAllSync<any>(`SELECT * FROM ${t}`);
  }
  const backup: FullBackup = {
    app: 'SayRep',
    backupVersion: 1,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  };
  return JSON.stringify(backup);
}

/**
 * Replace the entire database contents with a backup produced by
 * exportFullBackup. Throws (and leaves data untouched) on invalid input.
 */
export function importFullBackup(json: string): { sets: number; checkins: number } {
  let backup: FullBackup;
  try {
    backup = JSON.parse(json);
  } catch {
    throw new Error('Not a valid backup file (unreadable JSON).');
  }
  if (backup?.app !== 'SayRep' || typeof backup.tables !== 'object') {
    throw new Error('Not a SayRep backup file.');
  }
  for (const t of BACKUP_TABLES) {
    if (!Array.isArray(backup.tables[t])) {
      throw new Error(`Backup is missing the "${t}" table.`);
    }
  }

  const d = getDb();
  d.withTransactionSync(() => {
    // Children first on delete; parents first on insert.
    for (const t of ['set_entries', 'sessions', 'exercises', 'settings', 'weight_logs', 'checkins']) {
      d.runSync(`DELETE FROM ${t}`);
    }
    for (const t of BACKUP_TABLES) {
      const rows = backup.tables[t];
      if (!rows.length) continue;
      const cols = Object.keys(rows[0]);
      const stmt = d.prepareSync(
        `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      );
      try {
        for (const row of rows) {
          stmt.executeSync(cols.map((c) => row[c] ?? null));
        }
      } finally {
        stmt.finalizeSync();
      }
    }
  });
  return {
    sets: backup.tables.set_entries.length,
    checkins: backup.tables.checkins.length,
  };
}
