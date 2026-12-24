import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from './runtime';

export type BusinessRole = 'OPERATOR' | 'MANAGER' | 'TECH';
export type Role = BusinessRole | 'ACCOUNT_ADMIN';
export type User = { site: string; member: string; role: Role; sessionKey: string };
export type Result = { status: number; body: object };
export type Download = { status: 200; bytes: Buffer; type: string };

export class Rejected extends Error {
  constructor(readonly status: number, readonly code: string, readonly retryAfter?: number) {
    super(code);
  }
}

export function requireInput(value: unknown, status = 400, code = 'INVALID'): asserts value {
  if (!value) throw new Rejected(status, code);
}

export function identifier(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 80 && !/[^A-Za-z0-9_-]/.test(value);
}

export function note(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0') && [...value].length <= 500;
}

export function hash(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}

export function id() {
  return randomUUID().replaceAll('-', '');
}

export async function transact<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  let discard = false;
  // The pool drops its own listener while a client is checked out. Without one, a connection
  // ended by the database between two statements would stop the process.
  const broken = () => { discard = true; };
  db.on('error', broken);
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await db.query('ROLLBACK');
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    db.off('error', broken);
    db.release(discard);
  }
}
