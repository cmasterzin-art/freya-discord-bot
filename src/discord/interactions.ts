import {
  ButtonStyle as B,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits as P,
  ChannelType as C,
  type Interaction,
  type InteractionEditReplyOptions,
  type RepliableInteraction,
} from "discord.js";
import { allowed, team, teamInfo } from "../mode.js";
import { z } from "zod";
import {
  atomic,
  check,
  Fault,
  key,
  log,
  receipt,
  type Context,
  type DB,
} from "../db.js";
import { copy, modes, topics } from "../i18n/pt-BR.js";
import { edit, mode, save, settings } from "../profiles.js";
import { block, erase, report, review } from "../moderation.js";
import { reconnect, vote } from "../matches.js";
import { confirm, control, member, other } from "../sessions.js";
import { join, leave, waiting } from "../queue.js";
import { admin } from "./admin.js";
import {
  btn,
  card,
  icon,
  modal,
  note,
  palette,
  panel,
  profileModal,
  profileView,
  row,
  searching,
} from "./views.js";
import { connections, status } from "./private.js";
import { privateChannel } from "./gateway.js";
type UI = RepliableInteraction<"cached">;
const snow = z.string().regex(/^\d{17,20}$/);
const index = z.coerce.number().int().min(0).max(10000);
type Result = string | InteractionEditReplyOptions | ModalBuilder;
async function route(
  ctx: Context,
  i: UI,
  name: string,
  arg: string,
): Promise<Result> {
  const { tx, g: guild } = ctx,
    user = i.user.id;
  await receipt(ctx, user, i.id);
  check(
    !i.user.bot &&
      i.channel &&
      (team || ("nsfw" in i.channel && i.channel.nsfw)),
    "Use um canal com restrição de idade.",
  );
  if (i.isChatInputCommand() && (name === "admin" || name === "setup"))
    return admin(ctx, i);
  if (name === "privacidade")
    return {
      embeds: [
        team
          ? card("Teste da equipe", teamInfo)
          : card("Privacidade • 18+", copy.privacy),
      ],
    };
  if (name === "erase" || name === "excluir-perfil")
    return {
      embeds: [
        card(
          icon.trash + "  Excluir seu perfil?",
          "Perfil, histórico pessoal e matches deste servidor serão apagados. As medidas de segurança continuam válidas.",
          palette.danger,
        ),
      ],
      components: [
        row(btn("delete", "Confirmar exclusão", B.Danger, icon.trash)),
      ],
    };
  if (name === "delete") {
    await erase(ctx, user);
    return "Perfil excluído.";
  }
  if (name === "sair" || name === "leave") {
    await leave(ctx, user);
    return "Você está fora da fila.";
  }
  const cfg = await settings(ctx);
  if (name === "bloquear" && i.isChatInputCommand()) {
    const target = i.options.getUser("pessoa", true);
    check(!target.bot);
    await block(ctx, user, target.id);
    return "Bloqueio registrado.";
  }
  if (name === "block" || name === "stop") {
    const target =
      name === "block"
        ? other(await member(ctx, arg, user), user)
        : snow.parse(arg);
    await block(ctx, user, target);
    return "Bloqueio registrado.";
  }
  if (name === "denunciar" || name === "reports")
    return status(ctx, user, index.parse(arg || 0), true);
  if (name === "report") {
    await member(ctx, arg, user);
    return modal("send:" + arg, "Denúncia privada", [
      ["reason", "Descreva o ocorrido, sem dados sensíveis", 500],
    ]);
  }
  if (i.isModalSubmit() && name === "send") {
    await report(ctx, user, arg, i.fields.getTextInputValue("reason"));
    return "Denúncia privada registrada. A equipe poderá consultá-la. Em caso de violação, denuncie também pelo Discord.";
  }
  if (name === "end") return control(ctx, user, arg, "end");
  check(
    allowed(cfg, user, (id) => i.member.roles.cache.has(id)) &&
      !i.member.pending &&
      !i.member.isCommunicationDisabled(),
    team
      ? "Seu acesso ao servidor está limitado no momento (verificação pendente ou castigo ativo)."
      : "É necessário o cargo de adulto verificado e acesso ativo.",
  );
  const pc = i.guild.channels.cache.get(cfg.panel);
  check(
    pc?.type === C.GuildText &&
      (team || pc.nsfw) &&
      pc.permissionsFor(i.member).has(P.ViewChannel),
    "O painel precisa estar acessível.",
  );
  if (name === "painel") {
    const q = await waiting(ctx);
    return panel(
      cfg,
      ["texto", "voz", "flex"].map((m) => q.filter((t) => t.mode === m).length),
    );
  }
  if (name === "perfil" || name === "profile" || name === "edit") {
    const p = await tx.profile.findUnique({ where: key(guild, user) });
    return name === "edit" ? profileModal(p) : profileView(p);
  }
  if (i.isModalSubmit()) {
    const fields = Object.fromEntries(
      i.fields.fields.map((f) => [
        f.customId,
        i.fields.getTextInputValue(f.customId),
      ]),
    );
    if (name === "details") return profileView(await save(ctx, user, fields));
    if (name === "rate") {
      await review(ctx, user, arg, fields);
      return "Avaliação privada registrada. Obrigado!";
    }
  }
  if (i.isStringSelectMenu()) {
    const value = i.values[0];
    const change =
      name === "mode"
        ? { mode: Object.entries(modes).find(([, v]) => v === value)?.[0] }
        : name === "goal"
          ? { goal: value }
          : { interests: i.values };
    return profileView(await edit(ctx, user, change));
  }
  if (name === "buscar" || name === "join") {
    const choice = i.isChatInputCommand()
      ? (i.options.getString("modalidade") ??
        (await tx.profile.findUnique({ where: key(guild, user) }))?.mode)
      : arg;
    check(choice, "Complete o perfil em /perfil.");
    const picked = mode.parse(choice);
    await join(ctx, user, picked);
    return searching(picked);
  }
  if (name === "status" || name === "conversa")
    return status(ctx, user, index.parse(arg || 0));
  if (name === "links" || name === "matches")
    return connections(ctx, user, index.parse(arg || 0));
  if (
    name === "invite" ||
    name === "accept" ||
    name === "decline" ||
    name === "remove"
  )
    return reconnect(ctx, user, snow.parse(arg), name);
  if (name === "yes" || name === "no")
    return confirm(ctx, user, arg, name === "yes");
  if (name === "up" || name === "down")
    return vote(ctx, user, arg, name === "up");
  if (name === "voice" || name === "extend")
    return control(ctx, user, arg, name);
  if (name === "topic") {
    const s = await member(ctx, arg, user);
    check(s.phase === "LIVE" && s.phaseEnd > ctx.now);
    return topics[Math.floor(Math.random() * topics.length)]!;
  }
  if (name === "review") {
    await member(ctx, arg, user);
    return modal("rate:" + arg, "Avalie a conversa", [
      ["stars", "Qualidade de 1 a 5 estrelas", 1],
      ["respectful", "Houve respeito? Digite sim ou não", 3],
      ["behavior", "Conduta inadequada, sem dados sensíveis", 200, "", true],
    ]);
  }
  throw new Fault("Ação desconhecida.");
}
export async function handle(db: DB, i: Interaction) {
  if (
    !i.inCachedGuild() ||
    !(
      i.isButton() ||
      i.isChatInputCommand() ||
      i.isStringSelectMenu() ||
      i.isModalSubmit()
    )
  )
    return;
  const [name = "", arg = ""] = (
    i.isChatInputCommand() ? i.commandName : i.customId
  ).split(":");
  const opens = ["edit", "review", "report"].includes(name);
  const update = i.isStringSelectMenu();
  try {
    if (update) await i.deferUpdate();
    else if (!opens) await i.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await atomic(db, i.guildId, (c) => route(c, i, name, arg));
    if (result instanceof ModalBuilder) {
      if (i.isButton()) await i.showModal(result);
      return;
    }
    await i.editReply(
      typeof result === "string"
        ? { content: "", embeds: [note(result)] }
        : result,
    );
    if (name === "send") {
      const cfg = await db.settings.findUnique({ where: { guild: i.guildId } });
      const mod = cfg && i.guild.channels.cache.get(cfg.moderation);
      if (
        mod?.type === C.GuildText &&
        (team || mod.nsfw) &&
        privateChannel(mod)
      )
        await mod
          .send({
            embeds: [
              note(
                icon.report +
                  "  **Nova denúncia privada.** Use /admin denuncias para consultar.",
                "danger",
              ),
            ],
          })
          .catch((e) => log("moderation_notice_failed", e));
    }
    if (
      ["topic", "voice", "extend"].includes(name) &&
      typeof result === "string"
    ) {
      const s = await db.session.findFirst({
        where: { guild: i.guildId, id: arg, phase: "LIVE" },
      });
      const c = s?.room && i.guild.channels.cache.get(s.room);
      if (c && (c.type === C.GuildText || c.type === C.GuildVoice))
        await c
          .send({
            embeds: [
              note(
                (name === "topic"
                  ? icon.topic + "  **Novo assunto:** "
                  : name === "voice"
                    ? icon.voice + "  "
                    : icon.extend + "  ") + result,
                name === "topic" ? "lilac" : "brand",
              ),
            ],
          })
          .catch((e) => log("shared_notice_failed", e));
    }
  } catch (e) {
    const content =
      e instanceof Fault
        ? e.message
        : e instanceof z.ZodError
          ? "Confira os campos, os limites e os valores pedidos. Evite menções ou quebras de linha."
          : "Não foi possível concluir agora. Tente novamente.";
    if (!(e instanceof Fault || e instanceof z.ZodError))
      log("interaction_failed", e);
    const embeds = [note("⚠️  " + content, "danger")];
    if (i.deferred || i.replied) {
      if (update) await i.followUp({ embeds, flags: MessageFlags.Ephemeral });
      else await i.editReply({ content: "", embeds, components: [] });
    } else await i.reply({ embeds, flags: MessageFlags.Ephemeral });
  }
}
