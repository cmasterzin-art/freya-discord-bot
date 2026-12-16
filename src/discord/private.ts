import { ButtonStyle as B } from "discord.js";
import { check, day, key, type Context } from "../db.js";
import { current, other, participants } from "../sessions.js";
import { settings } from "../profiles.js";
import { btn, card, icon, palette, row, controls, time } from "./views.js";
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
            ? "  ·  " + icon.invite + " convite recebido"
            : "  ·  " + icon.wait + " convite enviado"
          : ""),
    );
    const buttons = incoming
      ? [
          btn("accept:" + target, label + " · Aceitar", B.Success, icon.yes),
          btn("decline:" + target, "Recusar", B.Secondary, icon.no),
        ]
      : pending
        ? [
            btn(
              "decline:" + target,
              label + " · Cancelar convite",
              B.Secondary,
              icon.wait,
            ),
          ]
        : [
            btn(
              "invite:" + target,
              label + " · Conversar",
              B.Primary,
              icon.text,
            ),
          ];
    return row(
      ...buttons,
      btn("remove:" + target, "Remover", B.Secondary, icon.trash),
      btn("stop:" + target, "Bloquear", B.Danger, icon.block),
    );
  });
  if (page || links.length > 4)
    components.push(
      row(
        btn(
          "links:" + (page - 1),
          "Anterior",
          B.Secondary,
          icon.prev,
        ).setDisabled(!page),
        btn(
          "links:" + (page + 1),
          "Próxima",
          B.Secondary,
          icon.next,
        ).setDisabled(links.length < 5),
      ),
    );
  return {
    embeds: [
      card(
        icon.links + "  Minhas conexões",
        lines.join("\n") ||
          "Nenhum match ainda.\nQuando os dois votarem **sim** depois de uma conversa, a conexão aparece aqui " +
            icon.heart,
        palette.soft,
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
      if (s.phase === "PENDING" || s.phase === "OPENING")
        lines.push(
          icon.flex +
            "  **Encontramos alguém!** Sua sala de " +
            modes[s.mode].toLowerCase() +
            " está sendo criada…",
        );
      else {
        lines.push(
          icon.room +
            "  **Sala** <#" +
            s.room +
            ">" +
            (s.call
              ? "  ·  " + icon.voice + " **Call** <#" + s.call + ">"
              : "") +
            "\n" +
            icon.wait +
            "  Termina " +
            time(s.phaseEnd),
        );
        components.push(...controls(s, cfg));
      }
    } else {
      const t = await tx.ticket.findUnique({ where: key(guild, user) });
      lines.push(
        t && t.expires > now
          ? icon.wait +
              "  Procurando em **" +
              modes[t.mode] +
              "** · a busca expira " +
              time(t.expires)
          : "Nenhuma busca em andamento. Use os botões do painel ou /buscar.",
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
      (s.ended ? icon.end : icon.text) +
        "  **" +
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
        btn("up:" + s.id, "Sim, quero", B.Success, icon.yes),
        btn("down:" + s.id, "Não", B.Secondary, icon.no),
      );
    }
    if (!reports && cfg.reviews)
      votes.push(btn("review:" + s.id, "Avaliar", B.Secondary, icon.star));
    votes.push(
      btn("report:" + s.id, "Denunciar", B.Secondary, icon.report),
      btn("block:" + s.id, "Bloquear", B.Secondary, icon.block),
    );
    components.push(row(...votes));
  }
  check(!reports || s, "Nenhuma conversa recente para denunciar.");
  const prefix = reports ? "reports:" : "status:";
  const nav = [btn(prefix + page, "Atualizar", B.Secondary, icon.refresh)];
  if (page)
    nav.push(btn(prefix + (page - 1), "Mais recente", B.Secondary, icon.next));
  if (recent.length > 1 || (s === active && recent.length))
    nav.push(btn(prefix + (page + 1), "Anterior", B.Secondary, icon.prev));
  components.push(row(...nav));
  return {
    embeds: [
      card(
        reports
          ? icon.report + "  Denúncia privada"
          : icon.room + "  Minha conversa",
        lines.join("\n\n"),
        reports ? palette.danger : palette.brand,
      ),
    ],
    components,
  };
}
