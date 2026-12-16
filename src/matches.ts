import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { after, check, day, minute, type Context } from "./db.js";
import {
  member,
  notice,
  notify,
  other,
  reserve,
  unblocked,
  current,
} from "./sessions.js";
import { pair } from "./matching.js";
import { eligible } from "./profiles.js";
import { z } from "zod";
export function voteKey() {
  return Buffer.from(
    z
      .string()
      .regex(/^[a-fA-F0-9]{64}$/)
      .parse(process.env.VOTE_KEY),
    "hex",
  );
}
function seal(secret: boolean, aad: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", voteKey(), iv);
  cipher.setAAD(Buffer.from(aad));
  return Buffer.concat([
    iv,
    cipher.update(Buffer.from([Number(secret)])),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function read(value: string, aad: string) {
  const buf = Buffer.from(value, "base64"),
    decipher = createDecipheriv("aes-256-gcm", voteKey(), buf.subarray(0, 12));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(buf.subarray(-16));
  return (
    Buffer.concat([
      decipher.update(buf.subarray(12, -16)),
      decipher.final(),
    ])[0] === 1
  );
}
export async function vote(
  ctx: Context,
  user: string,
  id: string,
  yes: boolean,
) {
  const { tx, g: guild, now } = ctx;
  const s = await member(ctx, id, user);
  const first = user === s.a;
  check(
    s.phase === "VOTING" && s.phaseEnd > now && !(first ? s.voteA : s.voteB),
    "Votação encerrada ou resposta já recebida.",
  );
  await unblocked(ctx, s.a, s.b);
  const aad = guild + ":" + id + ":";
  const previous = first ? s.voteB : s.voteA;
  await tx.notice.deleteMany({
    where: { guild, user, session: id, kind: "vote" },
  });
  if (!previous) {
    await tx.session.update({
      where: { guild, id },
      data: { [first ? "voteA" : "voteB"]: seal(yes, aad + user) },
    });
  } else {
    if (read(previous, aad + other(s, user)) && yes) {
      const { a, b } = s;
      await tx.link.upsert({
        where: { guild_a_b: { guild, a, b } },
        create: { guild, a, b },
        update: {},
      });
      await notify(ctx, s, "matched", after(now, day));
    }
    await tx.session.update({
      where: { guild, id },
      data: { phase: "CLOSED", voteA: null, voteB: null },
    });
  }
  return "Resposta registrada em sigilo.";
}
export async function reconnect(
  ctx: Context,
  user: string,
  target: string,
  action: "invite" | "accept" | "remove" | "decline",
) {
  const { tx, g: guild, now } = ctx;
  const { a, b } = pair(user, target),
    where = { guild_a_b: { guild, a, b } };
  const link = await tx.link.findUnique({ where });
  check(link, "Conexão indisponível.");
  const invitation = { guild, session: a + "-" + b, kind: "invite" };
  if (action === "remove") {
    await tx.notice.deleteMany({ where: invitation });
    await tx.link.delete({ where });
    return "Match removido.";
  }
  await unblocked(ctx, a, b);
  if (action === "decline") {
    await tx.notice.deleteMany({ where: invitation });
    await tx.link.update({ where, data: { invitedBy: null, until: null } });
    return "Convite cancelado.";
  }
  await eligible(ctx, user);
  await eligible(ctx, target);
  check(!(await current(ctx, user)), "Você já está em uma conversa.");
  if (action === "invite") {
    check(!link.until || link.until <= now, "Já existe um convite em aberto.");
    const until = after(now, 15 * minute);
    await tx.link.update({ where, data: { invitedBy: user, until } });
    await notice(ctx, target, invitation.session, "invite", until);
    return "Convite enviado. Ele vale por 15 minutos.";
  }
  check(
    link.invitedBy === target && link.until && link.until > now,
    "Convite expirado.",
  );
  await reserve(ctx, a, b, "texto");
  await tx.notice.deleteMany({ where: invitation });
  await tx.link.update({ where, data: { invitedBy: null, until: null } });
  return "Convite aceito! A sala de vocês está sendo criada. Abra Minha conversa para entrar.";
}
