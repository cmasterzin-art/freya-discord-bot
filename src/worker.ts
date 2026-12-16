import {
  after,
  atomic,
  day,
  key,
  log,
  minute,
  type Context,
  type DB,
} from "./db.js";
import type { Notice, Profile, Session, Settings } from "./generated/client.js";
import { dispatch, waiting } from "./queue.js";
import { activate, cancelPending, finish } from "./sessions.js";
export interface Rooms {
  authorized(cfg: Settings, user: string): Promise<boolean>;
  open(
    cfg: Settings,
    s: Session,
    people: Profile[],
    call: boolean,
  ): Promise<string>;
  remove(id: string): Promise<void>;
  present(id: string): boolean;
  warn(id: string): Promise<void>;
  deliver(cfg: Settings, n: Notice): Promise<void>;
  refresh(cfg: Settings, counts: number[]): Promise<string>;
  orphans(): { id: string; a: string; b: string }[];
}
async function expire(ctx: Context) {
  const { tx, g: guild, now } = ctx;
  const due = await tx.session.findMany({
    where: { guild, phase: { not: "CLOSED" }, phaseEnd: { lte: now } },
  });
  for (const s of due) {
    if (s.phase === "PENDING") await cancelPending(ctx, s);
    else if (s.phase === "VOTING")
      await tx.session.update({
        where: { guild, id: s.id },
        data: { phase: "CLOSED", voteA: null, voteB: null },
      });
    else await finish(ctx, s, s.phase !== "LIVE");
  }
  await tx.ticket.deleteMany({ where: { guild, expires: { lte: now } } });
  await tx.notice.deleteMany({ where: { guild, expires: { lte: now } } });
  await tx.link.updateMany({
    where: { guild, until: { lte: now } },
    data: { until: null, invitedBy: null },
  });
}
async function purge({ tx, g: guild, now }: Context) {
  const old = { guild, created: { lt: after(now, -180 * day) } };
  await tx.decision.deleteMany({ where: old });
  await tx.report.deleteMany({ where: old });
  await tx.review.deleteMany({
    where: { guild, created: { lt: after(now, -30 * day) } },
  });
  await tx.session.deleteMany({
    where: {
      guild,
      phase: "CLOSED",
      room: null,
      call: null,
      OR: [{ a: "" }, { ended: { lt: after(now, -30 * day) } }],
    },
  });
  await tx.receipt.deleteMany({
    where: { guild, created: { lt: after(now, -15 * minute) } },
  });
  await tx.restriction.deleteMany({ where: { guild, until: { lte: now } } });
}
async function attempt(event: string, task: () => Promise<void>) {
  try {
    await task();
  } catch (e) {
    log(event, e);
  }
}
export async function tick(
  db: DB,
  cfg: Settings,
  api: Rooms,
  at?: Date,
  maintenance = false,
) {
  const guild = cfg.guild;
  const run = <T>(fn: (c: Context) => Promise<T>) => atomic(db, guild, fn, at);
  const now = at ?? new Date();
  await run(async (ctx) => {
    await expire(ctx);
    if (maintenance) await purge(ctx);
    // Forma todos os pares possíveis no ciclo (o limite de salas vale em dispatch).
    for (let n = 0; n < 25 && (await dispatch(ctx)); n++);
  });
  const sessions = await db.session.findMany({
    where: {
      guild,
      OR: [
        { phase: { in: ["OPENING", "LIVE"] } },
        { room: { not: null } },
        { call: { not: null } },
      ],
    },
  });
  for (const s of sessions)
    await attempt("session_sync_failed", async () => {
      const { id } = s;
      if (s.phase !== "LIVE" && s.phase !== "OPENING") {
        for (const field of ["call", "room"] as const) {
          const channel = s[field];
          if (!channel) continue;
          await api.remove(channel);
          await run(async ({ tx }) => {
            await tx.session.updateMany({
              where: { guild, id, [field]: channel },
              data: { [field]: null },
            });
          });
        }
        return;
      }
      if (
        maintenance &&
        s.phase === "LIVE" &&
        (!(await api.authorized(cfg, s.a)) || !(await api.authorized(cfg, s.b)))
      ) {
        await run(async (ctx) => {
          const fresh = await ctx.tx.session.findFirst({
            where: { guild, id, phase: "LIVE" },
          });
          if (fresh) await finish(ctx, fresh, true);
        });
        for (const channel of [s.room, s.call])
          if (channel) await api.remove(channel);
        return;
      }
      if (
        s.phase === "LIVE" &&
        s.room &&
        (!api.present(s.room) || (s.call && !api.present(s.call)))
      ) {
        await run(async (ctx) => {
          const fresh = await ctx.tx.session.findFirst({
            where: { guild, id, phase: "LIVE" },
          });
          if (fresh) await finish(ctx, fresh);
        });
        return;
      }
      const call = s.phase === "LIVE" && s.voiceBy === "both" && !s.call;
      if (s.phase === "OPENING" || call) {
        const people = await db.profile.findMany({
          where: { guild, user: { in: [s.a, s.b] } },
        });
        if (people.length !== 2) return;
        const room = await api.open(cfg, s, people, call);
        const linked = await run(async (ctx) => {
          const fresh = await ctx.tx.session.findFirst({
            where: { guild, id, phase: s.phase, phaseEnd: { gt: ctx.now } },
          });
          if (!fresh) return false;
          if (call)
            await ctx.tx.session.update({
              where: { guild, id },
              data: { call: room },
            });
          else await activate(ctx, fresh, room);
          return true;
        });
        if (!linked) await api.remove(room);
      }
      if (s.room && !s.warned && +s.phaseEnd - +now <= 5 * minute) {
        for (const room of [s.room, s.call]) if (room) await api.warn(room);
        await run(async ({ tx }) => {
          await tx.session.updateMany({
            where: { guild, id, phaseEnd: s.phaseEnd },
            data: { warned: true },
          });
        });
      }
    });
  if (maintenance)
    for (const r of api.orphans())
      await attempt("orphan_failed", async () => {
        const owner = await db.session.findFirst({
          where: {
            guild,
            OR: [
              { room: r.id },
              { call: r.id },
              { a: r.a, b: r.b, phase: { in: ["OPENING", "LIVE"] } },
            ],
          },
        });
        if (owner) return;
        await api.remove(r.id);
      });
  const notices = await db.notice.findMany({
    where: { guild, next: { lte: now } },
    take: 40,
    orderBy: { next: "asc" },
  });
  for (const n of notices)
    await attempt("notice_failed", async () => {
      const pending = await db.notice.findFirst({
        where: { guild, id: n.id, expires: { gt: at ?? new Date() } },
      });
      if (
        !pending ||
        !(await db.profile.findUnique({ where: key(guild, n.user) }))
      )
        return;
      try {
        if (!(await api.authorized(cfg, n.user))) {
          await run(async (ctx) => {
            const s = await ctx.tx.session.findFirst({
              where: { id: n.session, guild, phase: "PENDING" },
            });
            if (s) await cancelPending(ctx, s, n.user);
            await ctx.tx.notice.deleteMany({ where: { guild, id: n.id } });
          });
          return;
        }
        await api.deliver(cfg, n);
        await db.notice.deleteMany({ where: { guild, id: n.id } });
      } catch (e) {
        await db.notice.updateMany({
          where: { guild, id: n.id },
          data: {
            attempts: { increment: 1 },
            next: after(now, Math.min(900, 10 * 2 ** n.attempts) * 1000),
          },
        });
        throw e;
      }
    });
  const tickets = await run(waiting);
  const message = await api.refresh(
    cfg,
    ["texto", "voz", "flex"].map(
      (m) => tickets.filter((t) => t.mode === m).length,
    ),
  );
  if (cfg.message !== message)
    await run(async ({ tx }) => {
      await tx.settings.updateMany({
        where: { guild, panel: cfg.panel },
        data: { message },
      });
    });
}
