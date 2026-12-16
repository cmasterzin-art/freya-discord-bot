import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "./generated/client.js";
import { z } from "zod";
export type Tx = Prisma.TransactionClient;
export class Fault extends Error {}
export function check(
  condition: unknown,
  message = "Esta ação não está disponível.",
): asserts condition {
  if (!condition) throw new Fault(message);
}
export function database() {
  const connectionString = z
    .string()
    .regex(/^postgres(ql)?:\/\//)
    .parse(process.env.DATABASE_URL);
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 12 }),
    log: [],
  });
}
export type DB = ReturnType<typeof database>;
export const key = (guild: string, user: string) => ({
  guild_user: { guild, user },
});
export const minute = 60000,
  day = 1440 * minute;
export const after = (now: Date, ms: number) => new Date(+now + ms);
export type Context = { tx: Tx; g: string; now: Date };
export async function atomic<T>(
  db: DB,
  g: string,
  work: (ctx: Context) => Promise<T>,
  at?: Date,
) {
  return db.$transaction(
    async (tx) => {
      // All writers take the same per-guild lock before reading mutable state.
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${g}, 0))`;
      return work({ tx, g, now: at ?? new Date() });
    },
    { isolationLevel: "ReadCommitted", maxWait: 10000, timeout: 15000 },
  );
}
export async function receipt(
  { tx, g, now }: Context,
  user: string,
  id: string,
) {
  const count = await tx.receipt.count({
    where: { guild: g, user, created: { gt: after(now, -10000) } },
  });
  check(count < 12, "Aguarde alguns segundos antes de tentar novamente.");
  const result = await tx.receipt.createMany({
    data: [{ guild: g, user, id, created: now }],
    skipDuplicates: true,
  });
  check(result.count, "Interação já processada.");
}
export function log(event: string, error?: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  console.log(
    JSON.stringify({
      time: new Date().toISOString(),
      event,
      code: /^(P?\d{3,6}|E[A-Z_]{2,20})$/.test(code) ? code : undefined,
    }),
  );
}
