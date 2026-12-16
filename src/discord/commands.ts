import {
  ChannelType as C,
  InteractionContextType as I,
  PermissionFlagsBits as P,
  SlashCommandBuilder,
} from "discord.js";
import { team } from "../mode.js";
import { modes } from "../i18n/pt-BR.js";
const command = (name: string, description: string) =>
  new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setContexts(I.Guild)
    .setNSFW(!team);
export const commands = [
  command("setup", "Configura o Freya neste servidor")
    .setDefaultMemberPermissions(P.ManageGuild)
    .addChannelOption((o) =>
      o
        .setName("painel")
        .setDescription(
          team ? "Canal de texto da equipe" : "Canal de texto 18+",
        )
        .addChannelTypes(C.GuildText)
        .setRequired(true),
    )
    .addChannelOption((o) =>
      o
        .setName("categoria")
        .setDescription("Categoria das salas temporárias")
        .addChannelTypes(C.GuildCategory)
        .setRequired(true),
    )
    .addChannelOption((o) =>
      o
        .setName("moderacao")
        .setDescription(
          team ? "Canal privado da moderação" : "Canal privado 18+ da equipe",
        )
        .addChannelTypes(C.GuildText)
        .setRequired(true),
    )
    .addRoleOption((o) =>
      o
        .setName(team ? "testadores" : "adultos")
        .setDescription(
          team
            ? "Cargo opcional de acesso para os testes"
            : "Cargo atribuído após verificação de maioridade",
        )
        .setRequired(!team),
    )
    .addRoleOption((o) =>
      o.setName("equipe").setDescription("Cargo administrativo do Freya"),
    ),
  command("painel", "Mostra as filas e os atalhos do Freya"),
  command("perfil", "Configura seus dados e preferências"),
  command(
    "buscar",
    "Entra na fila escolhida ou usa sua modalidade preferida",
  ).addStringOption((o) =>
    o
      .setName("modalidade")
      .setDescription("Tipo de conversa")
      .addChoices(
        ...Object.entries(modes).map(([value, name]) => ({ name, value })),
      ),
  ),
  command("sair", "Sai da fila ou recusa uma confirmação pendente"),
  command("conversa", "Confirma presença, abre as salas, vota ou avalia"),
  command("matches", "Mostra suas conexões e convites"),
  command("denunciar", "Denuncia uma conversa atual ou recente à equipe"),
  command("bloquear", "Impede novos encontros com uma pessoa").addUserOption(
    (o) =>
      o
        .setName("pessoa")
        .setDescription("Quem deseja bloquear?")
        .setRequired(true),
  ),
  command("privacidade", "Explica o uso de dados e seus direitos"),
  command("excluir-perfil", "Apaga o perfil e as conexões deste servidor"),
  command("admin", "Configuração, estatísticas e moderação")
    .addSubcommand((s) =>
      s
        .setName("testador")
        .setDescription("Libera ou revoga acesso individual no modo de equipe")
        .addUserOption((o) =>
          o
            .setName("pessoa")
            .setDescription("Participante da equipe")
            .setRequired(true),
        )
        .addBooleanOption((o) =>
          o
            .setName("adicionar")
            .setDescription("Sim para liberar, não para remover")
            .setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName("configurar")
        .setDescription("Consulta ou altera as regras")
        .addIntegerOption((o) =>
          o
            .setName("duracao")
            .setDescription("Minutos por sessão")
            .setMinValue(6)
            .setMaxValue(120),
        )
        .addIntegerOption((o) =>
          o
            .setName("limite")
            .setDescription("Sessões simultâneas")
            .setMinValue(1)
            .setMaxValue(25),
        )
        .addStringOption((o) =>
          o
            .setName("pesos")
            .setDescription(
              "Interesses, espera, objetivo e sorte. Exemplo 40,35,15,10",
            )
            .setMaxLength(15),
        )
        .addBooleanOption((o) =>
          o.setName("buscas").setDescription("Permitir novas buscas"),
        )
        .addBooleanOption((o) =>
          o.setName("voz").setDescription("Permitir voz"),
        )
        .addBooleanOption((o) =>
          o.setName("extensao").setDescription("Permitir extensão"),
        )
        .addBooleanOption((o) =>
          o.setName("avaliacoes").setDescription("Permitir avaliações"),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName("cargo")
        .setDescription("Altera cargos da equipe")
        .addRoleOption((o) =>
          o
            .setName("cargo")
            .setDescription("Cargo da equipe")
            .setRequired(true),
        )
        .addBooleanOption((o) =>
          o
            .setName("adicionar")
            .setDescription("Sim para incluir, não para remover")
            .setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s.setName("estatisticas").setDescription("Consulta totais agregados"),
    )
    .addSubcommand((s) =>
      s
        .setName("denuncias")
        .setDescription("Consulta denúncias em privado")
        .addIntegerOption((o) =>
          o
            .setName("pagina")
            .setDescription("Página")
            .setMinValue(1)
            .setMaxValue(10000),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName("decisoes")
        .setDescription("Consulta o histórico administrativo")
        .addIntegerOption((o) =>
          o
            .setName("pagina")
            .setDescription("Página")
            .setMinValue(1)
            .setMaxValue(10000),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName("decidir")
        .setDescription("Registra e aplica uma decisão")
        .addUserOption((o) =>
          o.setName("pessoa").setDescription("Participante").setRequired(true),
        )
        .addStringOption((o) =>
          o
            .setName("acao")
            .setDescription("Decisão")
            .setRequired(true)
            .addChoices(
              ...["suspender", "banir", "liberar"].map((value) => ({
                value,
                name: value,
              })),
            ),
        )
        .addStringOption((o) =>
          o
            .setName("motivo")
            .setDescription("Motivo sem dados sensíveis")
            .setRequired(true)
            .setMaxLength(250),
        )
        .addIntegerOption((o) =>
          o
            .setName("minutos")
            .setDescription("Suspensão em minutos, padrão de um dia")
            .setMinValue(1)
            .setMaxValue(43200),
        ),
    ),
].map((c) => {
  const data = c.toJSON();
  if (!team && data.name === "admin")
    data.options = data.options?.filter((o) => o.name !== "testador");
  return data;
});
