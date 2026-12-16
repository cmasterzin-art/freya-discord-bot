import { after, check, day, key, minute, type Context } from "./db.js";
import {
  member,
  current,
  finish,
  participants,
  other,
  cancelPending,
} from "./sessions.js";
import { pair } from "./matching.js";
import { safe, settings } from "./profiles.js";
import { z } from "zod";
export async function report(
  ctx: Context,
  user: string,
  id: string,
  reason: string,
) {
  const { tx, g: guild, now } = ctx;
  const s = await member(ctx, id, user);
  check(s.opened && (!s.ended || +now - +s.ended < 30 * day));
  check(
    (await tx.report.count({
      where: { guild, user, created: { gt: after(now, -day) } },
    })) < 10,
    "Limite diário de denúncias atingido. Fale com a equipe.",
  );
  const result = await tx.report.createMany({
    data: [
      {
        guild,
        user,
        session: id,
        target: other(s, user),
        reason: safe(500).parse(reason),
      },
    ],
    skipDuplicates: true,
  });
  check(result.count, "Denúncia já registrada.");
}
export const feedback = z.object({
  stars: z.coerce.number().int().min(1).max(5),
  respectful: z.preprocess(
    (v) =>
      typeof v === "string"
        ? v.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
        : v,
    z
      .enum(["sim", "s", "nao", "n"])
      .transform((v) => (v.startsWith("s") ? "sim" : "não")),
  ),
  behavior: z.union([safe(200), z.literal("")]),
});
export async function review(
  ctx: Context,
  user: string,
  id: string,
  input: unknown,
) {
  const { tx, g: guild, now } = ctx;
  const s = await member(ctx, id, user);
  check(
    (await settings(ctx)).reviews &&
      s.opened &&
      s.ended &&
      +now - +s.ended < day,
    "Avaliação indisponível.",
  );
  const { stars, respectful, behavior } = feedback.parse(input);
  const result = await tx.review.createMany({
    data: [
      {
        guild,
        user,
        session: id,
        stars,
        respectful: respectful === "sim",
        behavior: behavior || null,
      },
    ],
    skipDuplicates: true,
  });
  check(result.count, "Você já avaliou esta conversa.");
}
export async function block(ctx: Context, user: string, target: string) {
  const { tx, g: guild } = ctx;
  check(target !== user);
  const { a, b } = pair(user, target);
  await tx.block.createMany({
    data: [{ guild, user, target }],
    skipDuplicates: true,
  });
  await tx.link.deleteMany({ where: { guild, a, b } });
  const sessions = await tx.session.findMany({ where: { guild, a, b } });
  await tx.notice.deleteMany({
    where: {
      guild,
      session: { in: [a + "-" + b, ...sessions.map((s) => s.id)] },
    },
  });
  for (const s of sessions) {
    if (s.phase === "PENDING") await cancelPending(ctx, s, user);
    else if (s.phase !== "CLOSED") await finish(ctx, s, true);
  }
}
async function interrupt(ctx: Context, user: string) {
  const { tx, g: guild } = ctx;
  const s = await current(ctx, user);
  if (s?.phase === "PENDING") await cancelPending(ctx, s, user);
  else if (s) await finish(ctx, s, true);
  await tx.ticket.deleteMany({ where: { guild, user } });
}
export async function decide(
  ctx: Context,
  staff: string,
  target: string,
  action: "suspender" | "banir" | "liberar",
  reason: string,
  minutes: number,
) {
  const { tx, g: guild, now } = ctx;
  check(staff !== target);
  await tx.decision.create({
    data: {
      guild,
      staff,
      target,
      action: action === "suspender" ? action + " " + minutes + " min" : action,
      reason: safe(250).parse(reason),
    },
  });
  if (action === "liberar") {
    await tx.restriction.deleteMany({ where: { guild, user: target } });
    return;
  }
  const until =
    action === "banir"
      ? null
      : after(now, z.number().int().min(1).max(43200).parse(minutes) * minute);
  await tx.restriction.upsert({
    where: key(guild, target),
    create: { guild, user: target, until },
    update: { until },
  });
  await interrupt(ctx, target);
}
export async function erase(ctx: Context, user: string) {
  const { tx, g: guild } = ctx;
  await interrupt(ctx, user);
  const where = { guild, ...participants(user) };
  const sessions = await tx.session.findMany({ where, select: { id: true } });
  const ids = sessions.map((s) => s.id);
  const links = await tx.link.findMany({ where });
  await tx.notice.deleteMany({
    where: {
      guild,
      OR: [
        { user },
        { session: { in: [...ids, ...links.map((l) => l.a + "-" + l.b)] } },
      ],
    },
  });
  await tx.review.deleteMany({ where: { guild, session: { in: ids } } });
  await tx.link.deleteMany({ where });
  await tx.profile.deleteMany({ where: { guild, user } });
  await tx.profile.updateMany({
    where: { guild, lastPartner: user },
    data: { lastPartner: null },
  });
  await tx.session.deleteMany({ where: { ...where, room: null, call: null } });
  // Keep only the channel identifiers until Discord confirms deletion.
  await tx.session.updateMany({
    where,
    data: {
      a: "",
      b: "",
      phase: "CLOSED",
      accepted: [],
      voteA: null,
      voteB: null,
      voiceBy: null,
      extendBy: null,
    },
  });
}
