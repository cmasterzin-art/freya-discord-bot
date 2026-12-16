import {
  ChannelType as C,
  OverwriteType as O,
  PermissionFlagsBits as P,
  type Guild,
  type TextChannel,
  type VoiceChannel,
} from "discord.js";
import { allowed } from "../mode.js";
import type { Rooms } from "../worker.js";
import type {
  Settings,
  Session,
  Profile,
  Notice,
} from "../generated/client.js";
import { check } from "../db.js";
import { copy } from "../i18n/pt-BR.js";
import { icon, note, panel, welcome } from "./views.js";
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
      allow: [...access, P.ManageChannels, P.EmbedLinks],
    },
    ...[s.a, s.b].map((id) => ({
      id,
      type: O.Member,
      allow: access,
      deny: [P.ManageChannels],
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
    panel?.type === C.GuildText,
    "Escolha um canal de texto para o painel.",
  );
  check(
    category?.type === C.GuildCategory,
    "Selecione uma categoria para as salas.",
  );
  check(
    mod?.type === C.GuildText && privateChannel(mod) && mod.id !== panel.id,
    "Negue Ver canal a @everyone no canal de moderação.",
  );
  const me = g.members.me;
  check(
    me &&
      me.permissions.has([
        ...visible,
        P.EmbedLinks,
        P.Connect,
        P.Speak,
        P.ManageChannels,
      ]) &&
      panel.permissionsFor(me).has([...visible, P.EmbedLinks]) &&
      category
        .permissionsFor(me)
        .has([
          ...visible,
          P.EmbedLinks,
          P.Connect,
          P.Speak,
          P.ManageChannels,
        ]) &&
      mod.permissionsFor(me).has([P.ViewChannel, P.SendMessages]),
    "Confira as permissões do bot nos canais e na categoria.",
  );
}
// v0.4.2: as salas recebem o nome "<@ da pessoa 1> ♡ <@ da pessoa 2>".
// Em canais de texto o Discord não aceita espaços nem maiúsculas, então o
// nome já sai no formato que a API grava. A recuperação não depende do nome:
// usa as permissões explícitas das duas pessoas no canal.
export const handle = (username: string, fallback: string) =>
  username
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, "")
    .slice(0, 32) || fallback;
export function roomName(a: string, b: string, voice: boolean) {
  return voice ? a + " ♡ " + b : a + "-♡-" + b;
}
const people = (c: TextChannel | VoiceChannel, bot: string) =>
  c.permissionOverwrites.cache
    .filter((o) => o.type === O.Member && o.id !== bot)
    .map((o) => o.id);
export class Gateway implements Rooms {
  private signature = "";
  private updated = 0;
  constructor(private guild: Guild) {}
  private avatar() {
    return this.guild.client.user.displayAvatarURL({ size: 256 });
  }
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
    const result: { id: string; a: string; b: string }[] = [];
    const bot = this.guild.client.user.id;
    for (const c of this.guild.channels.cache.values()) {
      if (
        !(c.type === C.GuildText || c.type === C.GuildVoice) ||
        !c.name.includes("♡") ||
        !this.owned(c)
      )
        continue;
      const [x, y, ...rest] = people(c, bot).sort();
      if (x && y && !rest.length) result.push({ id: c.id, a: x, b: y });
    }
    return result;
  }
  async authorized(cfg: Settings, user: string) {
    const g = this.guild;
    try {
      const member = await g.members.fetch({ user, force: true });
      const panel = g.channels.cache.get(cfg.panel);
      return !!(
        allowed(cfg, user, (id) => member.roles.cache.has(id)) &&
        !member.user.bot &&
        !member.pending &&
        !member.isCommunicationDisabled() &&
        panel?.type === C.GuildText &&
        panel.permissionsFor(member).has(P.ViewChannel)
      );
    } catch (e) {
      if (e && typeof e === "object" && "code" in e && e.code === 10007)
        return false;
      throw e;
    }
  }
  async open(cfg: Settings, s: Session, people: Profile[], call: boolean) {
    const g = this.guild,
      voice = call || s.mode === "voz";
    validateChannels(g, cfg);
    for (const user of [s.a, s.b]) {
      check(await this.authorized(cfg, user));
    }
    const [ua, ub] = await Promise.all(
      [s.a, s.b].map((id) => g.client.users.fetch(id)),
    );
    const name = roomName(
      handle(ua!.username, s.a),
      handle(ub!.username, s.b),
      voice,
    );
    const type = voice ? C.GuildVoice : C.GuildText;
    // Reaproveita apenas uma sala desta mesma sessão (criada após o match),
    // nunca a de uma conversa anterior entre as mesmas pessoas.
    const existing = g.channels.cache.find(
      (c) =>
        (c.type === C.GuildText || c.type === C.GuildVoice) &&
        c.type === type &&
        c.permissionOverwrites.cache.has(s.a) &&
        c.permissionOverwrites.cache.has(s.b) &&
        c.parentId === cfg.category &&
        c.createdTimestamp >= +s.readyAt &&
        c.id !== s.room,
    );
    const opts = {
      name,
      parent: cfg.category,
      nsfw: false,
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
      channel.parentId !== cfg.category ||
      channel.permissionOverwrites.cache.some(
        (o) => ![s.a, s.b, g.id, g.client.user.id].includes(o.id),
      )
    ) {
      await this.remove(channel.id);
      throw new Error("unsafe_channel");
    }
    if (!channel.lastMessageId)
      await channel.send(welcome(s, cfg, people, this.avatar()));
    if (call && s.room) {
      const text = g.channels.cache.get(s.room);
      if (text?.type === C.GuildText)
        await text.send({
          embeds: [
            note(
              icon.voice +
                "  **Call criada:** <#" +
                channel.id +
                ">. Ela termina junto com esta sala.",
            ),
          ],
        });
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
    await c.send({
      embeds: [
        note(
          icon.wait +
            "  **Faltam 5 minutos.** A sala será excluída ao final. Não esqueçam de votar depois!",
          "warning",
        ),
      ],
    });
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
    const link =
      "https://discord.com/channels/" +
      cfg.guild +
      "/" +
      cfg.panel +
      (cfg.message ? "/" + cfg.message : "");
    await this.guild.client.users.send(n.user, {
      embeds: [
        note(
          icon.heart +
            "  **Freya**\n" +
            message +
            "\n\n[Abrir o painel](" +
            link +
            ")",
        ),
      ],
    });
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
    check(c?.type === C.GuildText);
    const data = panel(cfg, counts, this.avatar());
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
