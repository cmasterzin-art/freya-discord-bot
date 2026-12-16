import { after, check, minute, type Context } from "./db.js";
import type { Mode } from "./generated/client.js";
import { complete, eligible, settings } from "./profiles.js";
import { busy, current, cancelPending, reserve } from "./sessions.js";
import { choose, type Candidate } from "./matching.js";
export async function join(ctx: Context, user: string, mode: Mode) {
  const { tx, g: guild, now } = ctx;
  await eligible(ctx, user);
  const cfg = await settings(ctx);
  check(cfg.enabled, "As buscas estão pausadas.");
  check(cfg.voice || mode !== "voz", "A voz está desativada.");
  check(
    !(await current(ctx, user)),
    "Abra /conversa para acompanhar sua conexão.",
  );
  await tx.ticket.deleteMany({ where: { guild, user, expires: { lte: now } } });
  const result = await tx.ticket.createMany({
    data: [
      { guild, user, mode, joined: now, expires: after(now, 30 * minute) },
    ],
    skipDuplicates: true,
  });
  check(
    result.count,
    "Você já está na fila. Use /sair para mudar de modalidade.",
  );
}
export async function leave(ctx: Context, user: string) {
  const s = await current(ctx, user);
  if (s?.phase === "PENDING") await cancelPending(ctx, s, user);
  await ctx.tx.ticket.deleteMany({ where: { guild: ctx.g, user } });
}
export async function waiting({ tx, g: guild, now }: Context) {
  const held = await tx.session.findMany({
    where: { guild, phase: { in: [...busy] } },
    select: { a: true, b: true },
  });
  return tx.ticket.findMany({
    where: {
      guild,
      user: { notIn: held.flatMap((s) => [s.a, s.b]) },
      expires: { gt: now },
    },
    orderBy: [{ joined: "asc" }, { user: "asc" }],
  });
}
export async function dispatch(ctx: Context) {
  const { tx, g: guild, now } = ctx;
  const cfg = await settings(ctx);
  if (!cfg.enabled) return;
  const used = await tx.session.count({
    where: { guild, phase: { in: [...busy] } },
  });
  if (used >= cfg.capacity) return;
  const tickets = await waiting(ctx);
  if (tickets.length < 2) return;
  const user = { in: tickets.map((t) => t.user) };
  const people = new Map(
    (await tx.profile.findMany({ where: { guild, user } })).map((p) => [
      p.user,
      p,
    ]),
  );
  const restricted = new Set(
    (
      await tx.restriction.findMany({
        where: { guild, user, OR: [{ until: null }, { until: { gt: now } }] },
      })
    ).map((r) => r.user),
  );
  const queue: Candidate[] = [];
  for (const t of tickets) {
    const profile = people.get(t.user);
    if (complete(profile) && !restricted.has(t.user))
      queue.push({ ...t, profile });
  }
  const blocks = await tx.block.findMany({
    where: { guild, user, target: user },
  });
  const chosen = choose(
    queue,
    new Set(blocks.map((b) => b.user + ":" + b.target)),
    cfg.voice,
    cfg.weights,
    now,
  );
  if (chosen)
    return reserve(ctx, chosen.left.user, chosen.right.user, chosen.mode);
}
