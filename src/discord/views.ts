import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle as B,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  escapeMarkdown,
} from "discord.js";
import type { Profile, Session, Settings } from "../generated/client.js";
import { team, teamInfo } from "../mode.js";
import { complete } from "../profiles.js";
import { copy, interests, modes, goals, topics } from "../i18n/pt-BR.js";
import { common } from "../matching.js";

/** Paleta da Freya (v0.4). */
export const palette = {
  brand: 0xe8578f,
  soft: 0xf4a6c6,
  lilac: 0xa78bfa,
  success: 0x4ade80,
  warning: 0xfbbf24,
  danger: 0xf43f5e,
  neutral: 0x2b2d31,
} as const;
export type Tone = keyof typeof palette;

/** Emojis usados nos botões e títulos, num só lugar para manter a coerência. */
export const icon = {
  heart: "💗",
  text: "💬",
  voice: "🎙️",
  flex: "✨",
  profile: "🪪",
  links: "💞",
  room: "🚪",
  leave: "🚶",
  topic: "💡",
  extend: "⏳",
  end: "🔚",
  block: "🚫",
  report: "🚩",
  edit: "✏️",
  trash: "🗑️",
  yes: "💖",
  no: "🤍",
  star: "⭐",
  refresh: "🔄",
  prev: "◀️",
  next: "▶️",
  invite: "📨",
  check: "✅",
  wait: "⏱️",
} as const;

export const btn = (
  id: string,
  label: string,
  style: B.Primary | B.Secondary | B.Danger | B.Success = B.Secondary,
  emoji?: string,
) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
};
export const row = (...buttons: ButtonBuilder[]) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);
export const card = (
  title: string,
  description: string,
  color: number = palette.brand,
) =>
  new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description);
/** Resposta curta e elegante para mensagens simples do bot. */
export const note = (text: string, tone: Tone = "brand") =>
  new EmbedBuilder().setColor(palette[tone]).setDescription(text);
export const clean = (s: string) => escapeMarkdown(s);
export const time = (d: Date) => "<t:" + Math.floor(+d / 1000) + ":R>";
const bar = "─".repeat(22);

export function panel(cfg: Settings, counts: number[], avatar?: string) {
  const total = counts.reduce((a, b) => a + b, 0);
  const embed = card(
    icon.heart + "  Freya",
    "*" +
      copy.description +
      "*\n\n" +
      "**Como funciona**\n" +
      "`1`  Escolha uma modalidade abaixo\n" +
      "`2`  Encontrou alguém? A sala privada abre na hora\n" +
      "`3`  Gostaram da conversa? Os dois votam e vira **match** " +
      icon.heart +
      "\n" +
      bar,
  )
    .setAuthor({ name: "PRIMEIRO A CONVERSA • DEPOIS O MATCH" })
    .addFields(
      [
        [icon.text + "  Texto", counts[0]],
        [icon.voice + "  Voz", counts[1]],
        [icon.flex + "  Qualquer", counts[2]],
      ].map(([name, n]) => ({
        name: String(name),
        value: "```" + String(n).padStart(2, " ") + " na fila```",
        inline: true,
      })),
    )
    .setFooter({
      text: cfg.enabled
        ? (team ? "" : "Somente 18+  •  ") +
          (total
            ? total + " buscando agora"
            : "Seja a primeira pessoa na fila") +
          "  •  /privacidade"
        : "Buscas pausadas pela administração",
    })
    .setTimestamp(new Date());
  if (avatar) embed.setThumbnail(avatar);
  return {
    embeds: [embed],
    components: [
      row(
        btn("join:texto", "Texto", B.Primary, icon.text).setDisabled(
          !cfg.enabled,
        ),
        btn("join:voz", "Voz", B.Primary, icon.voice).setDisabled(
          !cfg.enabled || !cfg.voice,
        ),
        btn(
          "join:flex",
          "Qualquer modalidade",
          B.Success,
          icon.flex,
        ).setDisabled(!cfg.enabled),
      ),
      row(
        btn("profile", "Meu perfil", B.Secondary, icon.profile),
        btn("status", "Minha conversa", B.Secondary, icon.room),
        btn("links", "Conexões", B.Secondary, icon.links),
        btn("leave", "Sair da fila", B.Danger, icon.leave),
      ),
    ],
  };
}

export function searching(mode: string) {
  return {
    embeds: [
      card(
        icon.wait + "  Procurando alguém para você…",
        "Você entrou na fila de **" +
          (modes[mode as keyof typeof modes] ?? mode) +
          "**.\n\n" +
          "Assim que houver alguém compatível, a sala privada é criada " +
          "automaticamente e você recebe o link por mensagem privada. " +
          "Não é preciso confirmar nada.\n\n" +
          "-# A busca dura até 30 minutos.",
        palette.lilac,
      ),
    ],
    components: [
      row(
        btn("status", "Minha conversa", B.Primary, icon.room),
        btn("leave", "Sair da fila", B.Secondary, icon.leave),
      ),
    ],
  };
}

export function modal(
  id: string,
  title: string,
  fields: [string, string, number, string?, boolean?][],
) {
  const m = new ModalBuilder().setCustomId(id).setTitle(title);
  for (const [name, label, max, v, optional] of fields) {
    const input = new TextInputBuilder()
      .setCustomId(name)
      .setLabel(label)
      .setStyle(TextInputStyle.Short)
      .setMaxLength(max)
      .setRequired(!optional);
    if (v) input.setValue(v);
    m.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(input),
    );
  }
  return m;
}
export function profileModal(p: Profile | null) {
  return modal(
    "details",
    team ? "Freya • Seu perfil" : "Freya • Perfil de adulto",
    [
      ["alias", "Apelido", 32, p?.alias],
      ["bio", "Bio curta, sem dados sensíveis", 160, p?.bio, true],
      [
        "languages",
        "Idiomas separados por vírgula",
        100,
        p?.languages.join(","),
      ],
      ...(team
        ? []
        : [
            ["consent", "Tenho 18+ e aceito o uso e as DMs • ACEITO", 6] as [
              string,
              string,
              number,
            ],
          ]),
    ],
  );
}
function select(
  id: string,
  title: string,
  values: readonly string[],
  selected: string[],
  multiple = false,
) {
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(id)
      .setPlaceholder(title)
      .setMinValues(1)
      .setMaxValues(multiple ? values.length : 1)
      .addOptions(
        values.map((value) => ({
          label: value,
          value,
          default: selected.includes(value),
        })),
      ),
  );
}
export function profileView(p: Profile | null) {
  const buttons = row(
    btn(
      "edit",
      p
        ? "Editar dados"
        : team
          ? "Criar perfil e receber avisos"
          : "Criar perfil",
      B.Primary,
      icon.edit,
    ),
    btn("erase", "Excluir perfil", B.Danger, icon.trash),
  );
  if (!p)
    return {
      embeds: [
        card(
          icon.profile + "  Seu perfil",
          team
            ? teamInfo
            : copy.privacy +
                "\n\nAo digitar **ACEITO**, você confirma ter 18 anos ou mais e autoriza esse uso e as mensagens privadas de serviço.",
          palette.lilac,
        ),
      ],
      components: [buttons],
    };
  const ready = complete(p);
  const missing = [
    !p.interests.length && "interesses",
    !p.goal && "objetivo",
    !p.mode && "modalidade",
  ].filter(Boolean);
  const dash = "—";
  const embed = card(
    icon.profile + "  " + clean(p.alias),
    (p.bio ? "> " + clean(p.bio) + "\n\n" : "") +
      (ready
        ? icon.check +
          "  **Perfil completo.** Use os botões do painel ou /buscar."
        : "⚠️  Falta escolher: **" + missing.join(", ") + "**."),
    ready ? palette.brand : palette.warning,
  )
    .addFields(
      {
        name: "Idiomas",
        value: clean(p.languages.join(", ")) || dash,
        inline: true,
      },
      { name: "Objetivo", value: p.goal ?? dash, inline: true },
      {
        name: "Modalidade",
        value: p.mode ? modes[p.mode] : dash,
        inline: true,
      },
      {
        name: "Interesses",
        value: p.interests.length
          ? p.interests.map((i) => "`" + i + "`").join(" ")
          : dash,
      },
    )
    .setFooter({ text: "Cada escolha nos menus é salva automaticamente." });
  return {
    embeds: [embed],
    components: [
      select("interests", "Seus interesses", interests, p.interests, true),
      select("goal", "Objetivo", goals, p.goal ? [p.goal] : []),
      select(
        "mode",
        "Modalidade preferida",
        Object.values(modes),
        p.mode ? [modes[p.mode]] : [],
      ),
      buttons,
    ],
  };
}
export function controls(s: Session, cfg: Settings) {
  const a = [btn("topic:" + s.id, "Outro assunto", B.Secondary, icon.topic)];
  if (cfg.voice && s.mode === "texto" && !s.call)
    a.push(btn("voice:" + s.id, "Criar call", B.Primary, icon.voice));
  if (cfg.extend && !s.extended)
    a.push(btn("extend:" + s.id, "+10 min", B.Success, icon.extend));
  return [
    row(...a),
    row(
      btn("end:" + s.id, "Encerrar", B.Danger, icon.end),
      btn("block:" + s.id, "Bloquear", B.Secondary, icon.block),
      btn("report:" + s.id, "Denunciar", B.Secondary, icon.report),
    ),
  ];
}
export function welcome(
  s: Session,
  cfg: Settings,
  people: Profile[],
  avatar?: string,
) {
  const [a, b] = people;
  if (!a || !b) throw new Error("profiles_missing");
  const shared = common(a.interests, b.interests);
  const embed = card(
    icon.heart + "  Uma nova conversa começou",
    "<@" +
      s.a +
      ">  " +
      icon.heart +
      "  <@" +
      s.b +
      ">\n" +
      "Vocês têm **" +
      cfg.duration +
      " minutos** juntos. No final, cada um vota em segredo; se os dois quiserem, vira match.\n" +
      bar,
    palette.brand,
  )
    .addFields(
      ...people.map((p) => ({
        name: clean(p.alias),
        value: (p.bio ? clean(p.bio) : "*Sem bio*").slice(0, 1000),
        inline: true,
      })),
      {
        name: icon.flex + "  Em comum",
        value: shared.length
          ? shared.map((i) => "`" + i + "`").join(" ")
          : "Nada ainda — descubram juntos!",
      },
      {
        name: icon.topic + "  Para quebrar o gelo",
        value: topics[Math.floor(Math.random() * topics.length)]!,
      },
    )
    .setFooter({
      text: "Sala temporária  •  /conversa mostra o tempo restante  •  Respeite os limites da outra pessoa",
    });
  if (avatar) embed.setThumbnail(avatar);
  return {
    content: "<@" + s.a + "> <@" + s.b + ">",
    allowedMentions: { users: [s.a, s.b] },
    embeds: [embed],
    components: controls(s, cfg),
  };
}
