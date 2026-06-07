// AI-assisted (Copilot): MongoDB driver wiring with typed collection accessors.
// earning_events feeds the 2% pool aggregation; logs use TTL indexes to cap growth.
import { MongoClient, type Db, type Collection } from 'mongodb';
import { config } from '../config/index.js';

export interface EarningEvent {
  userId: number;
  amount: number; // minor units (cents)
  weekNo: number;
  source: string;
  ts: Date;
}

export interface GameLog {
  userId: number;
  matchId: string;
  eventType: string;
  payload: Record<string, unknown>;
  ts: Date;
}

export interface SystemLog {
  level: 'info' | 'warn' | 'error';
  component: string;
  message: string;
  context?: Record<string, unknown>;
  ts: Date;
}

const client = new MongoClient(config.MONGO_URL);
let db: Db | undefined;

export async function connectMongo(): Promise<Db> {
  if (!db) {
    await client.connect();
    db = client.db(config.MONGO_DB);
  }
  return db;
}

export function earningEvents(): Collection<EarningEvent> {
  if (!db) throw new Error('Mongo not connected - call connectMongo() first');
  return db.collection<EarningEvent>('earning_events');
}

export function gameLogs(): Collection<GameLog> {
  if (!db) throw new Error('Mongo not connected - call connectMongo() first');
  return db.collection<GameLog>('game_logs');
}

export function systemLogs(): Collection<SystemLog> {
  if (!db) throw new Error('Mongo not connected - call connectMongo() first');
  return db.collection<SystemLog>('system_logs');
}

const THIRTY_DAYS = 60 * 60 * 24 * 30;
const NINETY_DAYS = 60 * 60 * 24 * 90;

/** Create indexes for fast weekly aggregation + TTL retention caps (RFC §2.3). */
export async function ensureIndexes(): Promise<void> {
  await connectMongo();
  await earningEvents().createIndex({ weekNo: 1, ts: -1 });
  await gameLogs().createIndex({ ts: 1 }, { expireAfterSeconds: THIRTY_DAYS });
  await systemLogs().createIndex({ ts: 1 }, { expireAfterSeconds: NINETY_DAYS });
}

export async function logSystem(entry: Omit<SystemLog, 'ts'>): Promise<void> {
  try {
    await connectMongo();
    await systemLogs().insertOne({ ...entry, ts: new Date() });
  } catch {
    // logging must never crash a caller
  }
}

export async function closeMongo(): Promise<void> {
  await client.close();
  db = undefined;
}
