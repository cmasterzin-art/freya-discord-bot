import { ButtonStyle as B } from "discord.js";
import { check, day, key, type Context } from "../db.js";
import { current, other, participants } from "../sessions.js";
import { settings } from "../profiles.js";
import { btn, card, row, controls, time } from "./views.js";
import { copy, modes } from "../i18n/pt-BR.js";
export async function connections(ctx: Context, user: string, page: number) {
  const { tx, g: guild, now } = ctx;
  const links = await tx.link.findMany({
    where: { guild, ...participants(user) },
    orderBy: [{ created: "desc" }, { a: "asc" }, { b: "asc" }],
    take: 5,
    skip: page * 4,
  });
  const lines: string[] = [];
  const components = links.slice(0, 4).map((l, i) => {
    const target = other(l, user);
    const pending = l.until && l.until > now;
    const incoming = pending && l.invitedBy === target;
    const label = String(i + 1);
    lines.push(
      "**" +
        label +
        "**  <@" +
        target +
        ">" +
        (pending
          ? incoming
            ? "  ·  convite recebido"
            : "  ·  convite enviado"
          : ""),
    );
    const buttons = incoming
      ? [
          btn("accept:" + target, label + " · Aceitar", B.Primary),
          btn("decline:" + target, "Recusar"),
        ]
      : pending
        ? [btn("decline:" + target, label + " · Cancelar convite")]
        : [btn("invite:" + target, label + " · Conversar", B.Primary)];
    return row(
      ...buttons,
      btn("remove:" + target, "Remover"),
      btn("stop:" + target, "Bloquear", B.Danger),
    );
  });
  if (page || links.length > 4)
    components.push(
      row(
        btn("links:" + (page - 1), "Anterior").setDisabled(!page),
        btn("links:" + (page + 1), "Próxima").setDisabled(links.length < 5),
      ),
    );
  return {
    embeds: [
      card(
        "Minhas conexões",
        lines.join("\n") ||
          "Se houver interesse mútuo, seu match aparecerá aqui.",
        0xe28ab7,
      ),
    ],
    components,
  };
}
export async function status(
  ctx: Context,
  user: string,
  page: number,
  reports = false,
) {
  const { tx, g: guild, now } = ctx,
    cfg = await settings(ctx);
  const active = await current(ctx, user);
  const components = [];
  const lines: string[] = [];
  if (!reports) {
    if (active) {
      const s = active;
      if (s.phase === "PENDING") {
        lines.push(
          "**" + modes[s.mode] + "** · Convite expira " + time(s.phaseEnd),
        );
        if (s.accepted.includes(user)) lines.push("Presença confirmada.");
        components.push(
          row(
            btn("yes:" + s.id, "Estou disponível", B.Success).setDisabled(
              s.accepted.includes(user),
            ),
            btn("no:" + s.id, "Recusar", B.Danger),
          ),
        );
      } else if (s.phase === "OPENING")
        lines.push("Estamos preparando a sala.");
      else {
        lines.push(
          "Sala <#" +
            s.room +
            ">" +
            (s.call ? " e call <#" + s.call + ">" : "") +
            " · termina " +
            time(s.phaseEnd),
        );
        components.push(...controls(s, cfg));
      }
    } else {
      const t = await tx.ticket.findUnique({ where: key(guild, user) });
      lines.push(
        t && t.expires > now
          ? "Fila de " + modes[t.mode] + " · expira " + time(t.expires)
          : "Sem busca em andamento.",
      );
    }
  }
  const recent = await tx.session.findMany({
    where: {
      guild,
      ...participants(user),
      opened: { not: null },
      ended: { gt: new Date(+now - (reports ? 30 : 1) * day) },
    },
    orderBy: [{ ended: "desc" }, { id: "desc" }],
    take: 2,
    skip: reports && active?.phase === "LIVE" ? Math.max(0, page - 1) : page,
  });
  const s =
    reports && active?.phase === "LIVE" && page === 0 ? active : recent[0];
  if (s) {
    lines.push(
      "**" +
        (s.ended ? "Conversa encerrada" : "Conversa atual") +
        "** com <@" +
        other(s, user) +
        "> · " +
        time(s.ended ?? s.opened!),
    );
    const votes = [];
    if (
      !reports &&
      s.phase === "VOTING" &&
      s.phaseEnd > now &&
      !(s.a === user ? s.voteA : s.voteB)
    ) {
      lines.push(copy.vote + "\nPrazo " + time(s.phaseEnd));
      votes.push(
        btn("up:" + s.id, "Sim", B.Primary),
        btn("down:" + s.id, "Não"),
      );
    }
    if (!reports && cfg.reviews) votes.push(btn("review:" + s.id, "Avaliar"));
    votes.push(
      btn("report:" + s.id, "Denunciar"),
      btn("block:" + s.id, "Bloquear"),
    );
    components.push(row(...votes));
  }
  check(!reports || s, "Nenhuma conversa recente para denunciar.");
  const prefix = reports ? "reports:" : "status:";
  const nav = [btn(prefix + page, "Atualizar")];
  if (page) nav.push(btn(prefix + (page - 1), "Mais recente"));
  if (recent.length > 1 || (s === active && recent.length))
    nav.push(btn(prefix + (page + 1), "Anterior"));
  components.push(row(...nav));
  return {
    embeds: [
      card(reports ? "Denúncia privada" : "Minha conversa", lines.join("\n\n")),
    ],
    components,
  };
}
