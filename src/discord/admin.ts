import {
  PermissionFlagsBits as P,
  ChannelType as C,
  type ChatInputCommandInteraction,
} from "discord.js";
import { team } from "../mode.js";
import { z } from "zod";
import { check, type Context } from "../db.js";
import { adminAllowed, settings } from "../profiles.js";
import { decide } from "../moderation.js";
import { privateChannel, validateChannels } from "./gateway.js";
import { card, clean, time } from "./views.js";
import { waiting } from "../queue.js";
export const weights = z
  .string()
  .regex(/^\d{1,3}(,\d{1,3}){3}$/)
  .transform((s) => s.split(",").map(Number))
  .refine((v) => v.reduce((a, b) => a + b, 0) === 100);
export async function admin(
  ctx: Context,
  i: ChatInputCommandInteraction<"cached">,
) {
  const { tx, g: guild } = ctx,
    o = i.options,
    where = { guild },
    manage = i.memberPermissions.has(P.ManageGuild);
  if (i.commandName === "setup") {
    check(manage, "É necessário Gerenciar servidor.");
    const adult = team ? o.getRole("testadores") : o.getRole("adultos", true),
      staff = o.getRole("equipe");
    check(
      !adult?.managed &&
        adult?.id !== guild &&
        (!adult || staff?.id !== adult.id) &&
        staff?.id !== guild &&
        !staff?.managed,
      "Use cargos distintos, sem @everyone ou integrações.",
    );
    const data = {
      panel: o.getChannel("painel", true).id,
      category: o.getChannel("categoria", true).id,
      moderation: o.getChannel("moderacao", true).id,
      roles: staff ? [staff.id] : [],
      team,
      adultRole: team ? null : adult!.id,
      testRole: team ? (adult?.id ?? null) : null,
    };
    validateChannels(i.guild, data);
    const previous = await tx.settings.findUnique({ where });
    check(
      !previous || previous.team === team,
      "Use um banco de dados separado para cada ambiente.",
    );
    await tx.settings.upsert({
      where,
      create: { guild, ...data, testers: team ? [i.guild.ownerId] : [] },
      update: {
        ...data,
        message: previous?.panel === data.panel ? previous.message : null,
      },
    });
    return (
      "Configuração salva. O painel será publicado em <#" + data.panel + ">."
    );
  }
  const cfg = await settings(ctx);
  check(
    adminAllowed(manage, [...i.member.roles.cache.keys()], cfg),
    "Acesso exclusivo da equipe.",
  );
  const action = o.getSubcommand();
  if (action === "testador") {
    check(
      team && manage,
      "Apenas a administração do servidor pode gerenciar os testadores.",
    );
    const target = o.getUser("pessoa", true);
    check(
      !target.bot && target.id !== i.guild.ownerId,
      "Escolha outro membro da equipe.",
    );
    const add = o.getBoolean("adicionar", true);
    const testers = new Set(cfg.testers);
    if (add) testers.add(target.id);
    else {
      testers.delete(target.id);
      await tx.ticket.deleteMany({ where: { guild, user: target.id } });
    }
    await tx.settings.update({ where, data: { testers: [...testers] } });
    return add
      ? "Acesso de teste liberado."
      : "Acesso individual removido. Verifique também o cargo de testador.";
  }
  if (action === "cargo") {
    check(manage, "Apenas quem gerencia o servidor pode delegar acesso.");
    const role = o.getRole("cargo", true);
    check(
      role.id !== guild &&
        role.id !== cfg.adultRole &&
        role.id !== cfg.testRole &&
        !role.managed,
    );
    const roles = new Set(cfg.roles);
    if (o.getBoolean("adicionar", true)) roles.add(role.id);
    else roles.delete(role.id);
    await tx.settings.update({ where, data: { roles: [...roles] } });
    return "Cargos atualizados.";
  }
  if (action === "configurar") {
    const raw = o.getString("pesos");
    const data = {
      duration: o.getInteger("duracao") ?? cfg.duration,
      capacity: o.getInteger("limite") ?? cfg.capacity,
      weights: raw ? weights.parse(raw) : cfg.weights,
      enabled: o.getBoolean("buscas") ?? cfg.enabled,
      voice: o.getBoolean("voz") ?? cfg.voice,
      extend: o.getBoolean("extensao") ?? cfg.extend,
      reviews: o.getBoolean("avaliacoes") ?? cfg.reviews,
    };
    await tx.settings.update({ where, data });
    if (!data.enabled || !data.voice)
      await tx.ticket.deleteMany({
        where: { guild, mode: data.enabled ? "voz" : undefined },
      });
    const on = (b: boolean) => (b ? "sim" : "não");
    return [
      "Duração de " + data.duration + " min",
      "Limite de " + data.capacity + " sessões",
      "Pesos " + data.weights.join(" / "),
      "Buscas • " + on(data.enabled),
      "Voz • " + on(data.voice),
      "Extensão • " + on(data.extend),
      "Avaliações • " + on(data.reviews),
    ].join("\n");
  }
  if (action === "estatisticas") {
    const stats = await tx.review.aggregate({
      where,
      _avg: { stars: true },
      _count: true,
    });
    return [
      "Perfis • " + (await tx.profile.count({ where })),
      "Na fila • " + (await waiting(ctx)).length,
      "Conversas no histórico • " +
        (await tx.session.count({ where: { guild, opened: { not: null } } })),
      "Matches ativos • " + (await tx.link.count({ where })),
      "Avaliação média • " +
        (stats._count >= 5
          ? stats._avg.stars?.toFixed(1)
          : "amostra insuficiente"),
    ].join("\n");
  }
  check(
    i.channelId === cfg.moderation &&
      i.channel?.type === C.GuildText &&
      privateChannel(i.channel),
    "Use o canal privado da equipe.",
  );
  if (action === "decidir") {
    const target = o.getUser("pessoa", true);
    check(!target.bot);
    await decide(
      ctx,
      i.user.id,
      target.id,
      z.enum(["suspender", "banir", "liberar"]).parse(o.getString("acao")),
      o.getString("motivo", true),
      o.getInteger("minutos") ?? 1440,
    );
    return "Decisão aplicada e registrada.";
  }
  const query = {
    where,
    take: 3,
    skip: ((o.getInteger("pagina") ?? 1) - 1) * 3,
    orderBy: { created: "desc" as const },
  };
  const items =
    action === "denuncias"
      ? (await tx.report.findMany(query)).map(
          (r) =>
            time(r.created) +
            "  ·  <@" +
            r.user +
            "> → <@" +
            r.target +
            ">\n" +
            clean(r.reason),
        )
      : (await tx.decision.findMany(query)).map(
          (r) =>
            time(r.created) +
            "  ·  <@" +
            r.staff +
            "> → <@" +
            r.target +
            ">  ·  " +
            r.action +
            "\n" +
            clean(r.reason),
        );
  return {
    embeds: [
      card(
        action === "denuncias" ? "Denúncias privadas" : "Decisões",
        items.join("\n\n").slice(0, 4000) || "Nenhum registro nesta página.",
      ),
    ],
  };
}
