import { after, check, day, key, minute, type Context } from "./db.js";
import type { Session, Mode } from "./generated/client.js";
import { eligible, settings } from "./profiles.js";
import { pair } from "./matching.js";
export const busy = ["PENDING", "OPENING", "LIVE"] as const;
export const participants = (user: string) => ({
  OR: [{ a: user }, { b: user }],
});
export const other = (s: { a: string; b: string }, u: string) =>
  s.a === u ? s.b : s.a;
export async function current({ tx, g: guild }: Context, user: string) {
  return tx.session.findFirst({
    where: { guild, ...participants(user), phase: { in: [...busy] } },
  });
}
export async function member(
  { tx, g: guild }: Context,
  id: string,
  user: string,
) {
  const s = await tx.session.findFirst({
    where: { id, guild, ...participants(user) },
  });
  check(s, "Conversa indisponível.");
  return s;
}
export async function unblocked(
  { tx, g: guild }: Context,
  a: string,
  b: string,
) {
  check(
    !(await tx.block.findFirst({
      where: {
        guild,
        OR: [
          { user: a, target: b },
          { user: b, target: a },
        ],
      },
    })),
    "Conexão indisponível.",
  );
}
export async function notice(
  { tx, g: guild, now }: Context,
  user: string,
  session: string,
  kind: string,
  expires: Date,
) {
  await tx.notice.createMany({
    data: [{ guild, user, session, kind, expires, next: now }],
    skipDuplicates: true,
  });
}
export async function notify(
  ctx: Context,
  s: Session,
  kind: string,
  expires = s.phaseEnd,
) {
  for (const u of [s.a, s.b]) await notice(ctx, u, s.id, kind, expires);
}
export async function reserve(
  ctx: Context,
  x: string,
  y: string,
  mode: Mode,
  repeat = false,
) {
  const { tx, g: guild, now } = ctx;
  const cfg = await settings(ctx);
  check(x !== y && cfg.enabled && (cfg.voice || mode === "texto"));
  const { a, b } = pair(x, y);
  await unblocked(ctx, a, b);
  for (const u of [a, b]) {
    const p = await eligible(ctx, u);
    check(repeat || p.lastPartner !== other({ a, b }, u));
    check(!(await current(ctx, u)), "Já existe uma conversa em andamento.");
  }
  check(
    (await tx.session.count({ where: { guild, phase: { in: [...busy] } } })) <
      cfg.capacity,
    "Todas as salas estão ocupadas.",
  );
  // v0.4: quem entrou na fila já aceitou o que vier. A sessão nasce
  // confirmada pelos dois e vai direto para a abertura da sala.
  await tx.ticket.deleteMany({ where: { guild, user: { in: [a, b] } } });
  return tx.session.create({
    data: {
      guild,
      a,
      b,
      mode,
      readyAt: now,
      phase: "OPENING",
      phaseEnd: after(now, 2 * minute),
      accepted: [a, b],
    },
  });
}
export async function finish(ctx: Context, s: Session, cancel = false) {
  const { tx, g: guild, now } = ctx;
  const voting = !cancel && s.phase === "LIVE";
  const phaseEnd = after(now, voting ? day : 0);
  await tx.notice.deleteMany({ where: { guild, session: s.id } });
  const done = await tx.session.update({
    where: { guild, id: s.id },
    data: {
      phase: voting ? "VOTING" : "CLOSED",
      ended: now,
      phaseEnd,
      voteA: null,
      voteB: null,
      accepted: [],
      voiceBy: null,
      extendBy: null,
    },
  });
  if (voting) await notify(ctx, done, "vote");
  return done;
}
export async function cancelPending(
  ctx: Context,
  s: Session,
  declined?: string,
) {
  // A reserved queue ticket keeps its original mode and seniority until confirmation.
  const remove = [s.a, s.b].filter(
    (u) => u === declined || (!declined && !s.accepted.includes(u)),
  );
  await ctx.tx.ticket.deleteMany({
    where: { guild: ctx.g, user: { in: remove } },
  });
  await finish(ctx, s, true);
}
export async function confirm(
  ctx: Context,
  user: string,
  id: string,
  yes: boolean,
) {
  const { tx, g: guild, now } = ctx;
  const s = await member(ctx, id, user);
  check(s.phase === "PENDING" && s.phaseEnd > now, "Este convite expirou.");
  if (!yes) {
    await cancelPending(ctx, s, user);
    return "Convite recusado.";
  }
  check(!s.accepted.includes(user), "Presença já confirmada.");
  const cfg = await settings(ctx);
  check(cfg.enabled && (cfg.voice || s.mode === "texto"));
  await eligible(ctx, user);
  await unblocked(ctx, s.a, s.b);
  const accepted = [...s.accepted, user];
  const ready = accepted.length === 2;
  if (ready) {
    await eligible(ctx, other(s, user));
    await tx.ticket.deleteMany({ where: { guild, user: { in: [s.a, s.b] } } });
  }
  await tx.notice.deleteMany({ where: { guild, session: id, user } });
  await tx.session.update({
    where: { guild, id },
    data: {
      accepted,
      ...(ready ? { phase: "OPENING", phaseEnd: after(now, 2 * minute) } : {}),
    },
  });
  return ready
    ? "Presenças confirmadas. A sala será aberta em instantes."
    : "Presença confirmada. Aguarde a outra pessoa.";
}
export async function activate(ctx: Context, s: Session, room: string) {
  const { tx, g: guild, now } = ctx;
  const cfg = await settings(ctx);
  check(s.phase === "OPENING" && s.phaseEnd > now && s.accepted.length === 2);
  const live = await tx.session.update({
    where: { guild, id: s.id },
    data: {
      phase: "LIVE",
      room,
      opened: now,
      phaseEnd: after(now, cfg.duration * minute),
    },
  });
  for (const user of [s.a, s.b])
    await tx.profile.update({
      where: key(guild, user),
      data: { lastPartner: other(s, user) },
    });
  await notify(ctx, live, "live");
  return live;
}
export async function control(
  ctx: Context,
  user: string,
  id: string,
  action: "voice" | "extend" | "end",
) {
  const { tx, g: guild, now } = ctx;
  const s = await member(ctx, id, user);
  check(s.phase === "LIVE" && s.phaseEnd > now, "A conversa já terminou.");
  if (action === "end") {
    await finish(ctx, s);
    return "Conversa encerrada.";
  }
  const cfg = await settings(ctx);
  const voice = action === "voice";
  check(
    voice
      ? cfg.voice && s.mode === "texto" && !s.call && s.voiceBy !== "both"
      : cfg.extend && !s.extended,
  );
  const request = voice ? s.voiceBy : s.extendBy;
  check(request !== user, "Você já confirmou. Aguarde a outra pessoa.");
  const agreed = request !== null;
  const data = voice
    ? { voiceBy: agreed ? "both" : user }
    : agreed
      ? {
          extended: true,
          extendBy: null,
          phaseEnd: after(s.phaseEnd, 10 * minute),
          warned: false,
        }
      : { extendBy: user };
  await tx.session.update({ where: { guild, id }, data });
  return agreed
    ? voice
      ? "Voz autorizada pelos dois. A call será criada."
      : "Os dois concordaram. Mais dez minutos!"
    : voice
      ? "Pedido de call enviado. Para concordar, a outra pessoa deve clicar em Criar call."
      : "Pedido de extensão enviado. Para concordar, a outra pessoa deve clicar em Estender 10 min.";
}
