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
export const btn = (
  id: string,
  label: string,
  style: B.Primary | B.Secondary | B.Danger | B.Success = B.Secondary,
) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
export const row = (...buttons: ButtonBuilder[]) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);
export const card = (title: string, description: string, color = 0x9754e9) =>
  new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description);
export const clean = (s: string) => escapeMarkdown(s);
export const time = (d: Date) => "<t:" + Math.floor(+d / 1000) + ":R>";
export function panel(cfg: Settings, counts: number[]) {
  const embed = card(copy.title, copy.description)
    .setAuthor({ name: "✦   PRIMEIRO A CONVERSA. DEPOIS O MATCH." })
    .addFields(
      ["✎   Texto", "♬   Voz", "✧   Flexível"].map((name, i) => ({
        name,
        value: "**" + counts[i] + "** na fila",
        inline: true,
      })),
    )
    .setFooter({
      text: cfg.enabled
        ? team
          ? "Teste da equipe   •   Confirme sua presença em Minha conversa"
          : "18+   •   Confirme sua presença em Minha conversa   •   /privacidade"
        : "Buscas pausadas pela administração",
    });
  return {
    embeds: [embed],
    components: [
      row(
        btn("join:texto", "Buscar texto", B.Primary).setDisabled(!cfg.enabled),
        btn("join:voz", "Buscar voz", B.Primary).setDisabled(
          !cfg.enabled || !cfg.voice,
        ),
        btn("join:flex", "Buscar qualquer modalidade", B.Primary).setDisabled(
          !cfg.enabled,
        ),
      ),
      row(
        btn("profile", "Configurar perfil"),
        btn("links", "Minhas conexões"),
        btn("status", "Minha conversa"),
        btn("leave", "Sair da fila"),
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
    team ? "Freya • Perfil de teste" : "Freya • Perfil de adulto",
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
    ),
    btn("erase", "Excluir perfil", B.Danger),
  );
  if (!p)
    return {
      embeds: [
        card(
          "Seu perfil",
          team
            ? teamInfo
            : copy.privacy +
                "\n\nAo digitar **ACEITO**, você confirma ter 18 anos ou mais e autoriza esse uso e as mensagens privadas de serviço.",
        ),
      ],
      components: [buttons],
    };
  const message = [
    clean(p.alias),
    clean(p.bio),
    clean(p.languages.join(", ")),
    p.interests.join(", "),
    p.goal,
    p.mode ? modes[p.mode] : null,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    embeds: [
      card(
        complete(p)
          ? "Perfil completo"
          : "Escolha interesses, objetivo e modalidade",
        message +
          "\n\nCada escolha é salva automaticamente. Use /buscar quando quiser.",
        0xc1a4fb,
      ),
    ],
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
  const a = [btn("topic:" + s.id, "Outro assunto")];
  if (cfg.voice && s.mode === "texto" && !s.call)
    a.push(btn("voice:" + s.id, "Criar call", B.Primary));
  if (cfg.extend && !s.extended)
    a.push(btn("extend:" + s.id, "Estender 10 min", B.Primary));
  return [
    row(...a),
    row(
      btn("end:" + s.id, "Encerrar", B.Danger),
      btn("block:" + s.id, "Bloquear"),
      btn("report:" + s.id, "Denunciar"),
    ),
  ];
}
export function welcome(s: Session, cfg: Settings, people: Profile[]) {
  const [a, b] = people;
  if (!a || !b) throw new Error("profiles_missing");
  const about = people
    .map(
      (p) =>
        "<@" + p.user + ">  ·  **" + clean(p.alias) + "**\n" + clean(p.bio),
    )
    .join("\n");
  const shared =
    common(a.interests, b.interests).join(" · ") || "Descubram juntos!";
  return {
    embeds: [
      card(
        "Uma nova conversa",
        about +
          "\n\n**Em comum**\n" +
          shared +
          "\n\n**Para começar**\n" +
          topics[Math.floor(Math.random() * topics.length)],
        0xea91bd,
      ).setFooter({
        text: "Sala temporária • /conversa mostra o tempo restante • Respeite os limites da outra pessoa.",
      }),
    ],
    components: controls(s, cfg),
  };
}
