import {
  ChannelType as C,
  OverwriteType as O,
  PermissionFlagsBits as P,
  type Guild,
  type TextChannel,
  type VoiceChannel,
} from "discord.js";
import type { Rooms } from "../worker.js";
import type {
  Settings,
  Session,
  Profile,
  Notice,
} from "../generated/client.js";
import { check } from "../db.js";
import { copy } from "../i18n/pt-BR.js";
import { panel, welcome } from "./views.js";
const visible = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory];
export function permissions(
  guild: string,
  bot: string,
  s: Session,
  voice: boolean,
) {
  const access = voice ? [...visible, P.Connect, P.Speak] : visible;
  return [
    { id: guild, type: O.Role, deny: [P.ViewChannel, P.Connect] },
    {
      id: bot,
      type: O.Member,
      allow: [...access, P.ManageChannels, P.ManageRoles, P.EmbedLinks],
    },
    ...[s.a, s.b].map((id) => ({
      id,
      type: O.Member,
      allow: access,
      deny: [
        P.CreateInstantInvite,
        P.CreatePrivateThreads,
        P.CreatePublicThreads,
        P.ManageChannels,
        P.ManageRoles,
        P.MentionEveryone,
      ],
    })),
  ];
}
export function privateChannel(c: TextChannel) {
  return (
    c.permissionOverwrites.cache.get(c.guild.id)?.deny.has(P.ViewChannel) &&
    c.permissionOverwrites.cache.every(
      (o) => !o.allow.has(P.ViewChannel) || o.id !== c.guild.id,
    )
  );
}
export function validateChannels(
  g: Guild,
  cfg: Pick<Settings, "panel" | "category" | "moderation">,
) {
  const panel = g.channels.cache.get(cfg.panel),
    category = g.channels.cache.get(cfg.category),
    mod = g.channels.cache.get(cfg.moderation);
  check(
    panel?.type === C.GuildText && panel.nsfw,
    "O painel exige um canal de texto com restrição de idade.",
  );
  check(
    category?.type === C.GuildCategory,
    "Selecione uma categoria para as salas.",
  );
  check(
    mod?.type === C.GuildText && privateChannel(mod) && mod.id !== panel.id,
    "Negue Ver canal a @everyone no canal privado da equipe.",
  );
  const me = g.members.me;
  check(
    me &&
      panel.permissionsFor(me).has([...visible, P.EmbedLinks]) &&
      category
        .permissionsFor(me)
        .has([
          ...visible,
          P.EmbedLinks,
          P.Connect,
          P.Speak,
          P.ManageChannels,
          P.ManageRoles,
        ]) &&
      mod.permissionsFor(me).has([P.ViewChannel, P.SendMessages]),
    "Confira as permissões do bot nos canais e na categoria.",
  );
}
export class Gateway implements Rooms {
  private signature = "";
  private updated = 0;
  constructor(private guild: Guild) {}
  present(id: string) {
    return this.guild.channels.cache.has(id);
  }
  private owned(c: TextChannel | VoiceChannel) {
    return (
      c.permissionOverwrites.cache
        .get(this.guild.client.user.id)
        ?.allow.has(P.ManageChannels) &&
      c.permissionOverwrites.cache.get(this.guild.id)?.deny.has(P.ViewChannel)
    );
  }
  orphans() {
    const result: { id: string; session: string }[] = [];
    for (const c of this.guild.channels.cache.values()) {
      const m = /^freya-([0-9a-f-]{36})-(sala|call)$/.exec(c.name);
      if (
        m?.[1] &&
        (c.type === C.GuildText || c.type === C.GuildVoice) &&
        this.owned(c)
      )
        result.push({ id: c.id, session: m[1] });
    }
    return result;
  }
  async open(cfg: Settings, s: Session, people: Profile[], call: boolean) {
    const g = this.guild,
      voice = call || s.mode === "voz";
    validateChannels(g, cfg);
    for (const user of [s.a, s.b]) {
      const member = await g.members.fetch({ user, force: true });
      check(
        member.roles.cache.has(cfg.adultRole) &&
          !member.user.bot &&
          !member.pending &&
          !member.isCommunicationDisabled() &&
          g.channels.cache
            .get(cfg.panel)
            ?.permissionsFor(member)
            ?.has(P.ViewChannel),
      );
    }
    const name = "freya-" + s.id + (call ? "-call" : "-sala");
    const existing = g.channels.cache.find((c) => c.name === name);
    const opts = {
      name,
      parent: cfg.category,
      nsfw: true,
      permissionOverwrites: permissions(g.id, g.client.user.id, s, voice),
    };
    const channel =
      existing ??
      (voice
        ? await g.channels.create({ ...opts, type: C.GuildVoice, userLimit: 2 })
        : await g.channels.create({ ...opts, type: C.GuildText }));
    check(
      (channel.type === C.GuildText || channel.type === C.GuildVoice) &&
        this.owned(channel),
    );
    if (
      !channel.nsfw ||
      channel.parentId !== cfg.category ||
      channel.permissionOverwrites.cache.some(
        (o) => ![s.a, s.b, g.id, g.client.user.id].includes(o.id),
      )
    ) {
      await this.remove(channel.id);
      throw new Error("unsafe_channel");
    }
    if (!channel.lastMessageId) await channel.send(welcome(s, cfg, people));
    if (call && s.room) {
      const text = g.channels.cache.get(s.room);
      if (text?.type === C.GuildText)
        await text.send(
          "Call disponível em <#" +
            channel.id +
            ">. Ela termina junto com esta sala.",
        );
    }
    return channel.id;
  }
  async remove(id: string) {
    try {
      await this.guild.channels.delete(id, "Conversa temporária encerrada");
    } catch (e) {
      if (!(e && typeof e === "object" && "code" in e && e.code === 10003))
        throw e;
    }
  }
  async warn(id: string) {
    const c = this.guild.channels.cache.get(id);
    check(c?.type === C.GuildText || c?.type === C.GuildVoice);
    await c.send(
      "Restam cinco minutos ou menos. A sala será excluída ao final.",
    );
  }
  async deliver(cfg: Settings, n: Notice) {
    const texts: Record<string, string> = {
      pending: copy.pending,
      live: copy.live,
      vote:
        copy.vote +
        " Responda em Minha conversa em até 24 horas. Você também pode avaliar a experiência.",
      matched: copy.matched,
      invite: copy.invite,
    };
    const message = texts[n.kind];
    check(message);
    await this.guild.client.users.send(
      n.user,
      "**Freya**  ·  " +
        message +
        "\nhttps://discord.com/channels/" +
        cfg.guild +
        "/" +
        cfg.panel +
        (cfg.message ? "/" + cfg.message : ""),
    );
  }
  async refresh(cfg: Settings, counts: number[]) {
    const sig = JSON.stringify([
      cfg.panel,
      cfg.message,
      cfg.enabled,
      cfg.voice,
      counts,
    ]);
    if (
      cfg.message &&
      sig === this.signature &&
      Date.now() - this.updated < 60000
    )
      return cfg.message;
    const c = this.guild.channels.cache.get(cfg.panel);
    check(c?.type === C.GuildText && c.nsfw);
    const data = panel(cfg, counts);
    let message;
    if (cfg.message) {
      try {
        message = await c.messages.edit(cfg.message, data);
      } catch (e) {
        if (!(e && typeof e === "object" && "code" in e && e.code === 10008))
          throw e;
      }
    }
    message ??= await c.send(data);
    this.signature = sig;
    this.updated = Date.now();
    return message.id;
  }
}
