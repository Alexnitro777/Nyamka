import { and, asc, eq, or } from 'drizzle-orm';
import { db, pool } from './db';
import { marriages } from './schema';

export interface MarriageRecord {
  guildId: string;
  userA: string;
  userB: string;
  marriedAt: number;
}

let tableReady: Promise<void> | null = null;

function ensureMarriageTable(): Promise<void> {
  if (!tableReady) {
    tableReady = pool
      .execute(
        `CREATE TABLE IF NOT EXISTS \`marriages\` (
          \`guildId\` varchar(32) NOT NULL,
          \`userA\` varchar(32) NOT NULL,
          \`userB\` varchar(32) NOT NULL,
          \`marriedAt\` bigint NOT NULL,
          PRIMARY KEY (\`guildId\`, \`userA\`),
          UNIQUE KEY \`idx_marriages_guild_user_b\` (\`guildId\`, \`userB\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
      )
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

export async function getMarriage(
  guildId: string,
  userId: string,
): Promise<MarriageRecord | null> {
  await ensureMarriageTable();
  const [row] = await db
    .select()
    .from(marriages)
    .where(
      and(
        eq(marriages.guildId, guildId),
        or(eq(marriages.userA, userId), eq(marriages.userB, userId)),
      ),
    )
    .limit(1);

  if (!row) return null;
  return {
    guildId: row.guildId,
    userA: row.userA,
    userB: row.userB,
    marriedAt: row.marriedAt,
  };
}

export async function getGuildMarriages(guildId: string): Promise<MarriageRecord[]> {
  await ensureMarriageTable();
  const rows = await db
    .select()
    .from(marriages)
    .where(eq(marriages.guildId, guildId))
    .orderBy(asc(marriages.marriedAt));

  return rows.map((row) => ({
    guildId: row.guildId,
    userA: row.userA,
    userB: row.userB,
    marriedAt: row.marriedAt,
  }));
}

export function getPartnerId(record: MarriageRecord, userId: string): string {
  return record.userA === userId ? record.userB : record.userA;
}

export async function createMarriage(
  guildId: string,
  user1: string,
  user2: string,
  marriedAt = Date.now(),
): Promise<MarriageRecord> {
  await ensureMarriageTable();
  const [userA, userB] = user1 < user2 ? [user1, user2] : [user2, user1];
  await db.insert(marriages).values({
    guildId,
    userA,
    userB,
    marriedAt,
  });
  return { guildId, userA, userB, marriedAt };
}

export async function deleteMarriage(
  guildId: string,
  user1: string,
  user2: string,
): Promise<boolean> {
  await ensureMarriageTable();
  const [userA, userB] = user1 < user2 ? [user1, user2] : [user2, user1];
  const [result] = await db
    .delete(marriages)
    .where(
      and(
        eq(marriages.guildId, guildId),
        eq(marriages.userA, userA),
        eq(marriages.userB, userB),
      ),
    );
  return result.affectedRows > 0;
}
