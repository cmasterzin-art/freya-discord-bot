# Freya · v0.1.0

**Primeiro a conversa. Depois o match.**

Bot para comunidades adultas no Discord. Duas pessoas confirmam disponibilidade, conversam em uma sala temporária e decidem em privado se querem continuar em contato. A experiência dos participantes ocorre no Discord, em português brasileiro.

[Implantação e convite](DEPLOYMENT.md) · [Arquitetura](ARCHITECTURE.md) · [Privacidade e segurança](SECURITY.md) · [Testes](TESTING.md) · [Histórico](CHANGELOG.md)

## Comece em um servidor de homologação

Use uma aplicação dedicada e PostgreSQL 17. A imagem executa Node.js 24, TypeScript compilado, discord.js 14 e Prisma 7. O Freya usa apenas o intent Guilds. Não precisa de IA, painel web, gravação de áudio nem acesso ao conteúdo das mensagens.

1. Siga o [guia do Discord](DEPLOYMENT.md) para criar o bot e convidá-lo. Prepare um canal de painel 18+, uma categoria exclusiva, um canal privado 18+ da equipe e um cargo de adulto verificado.
2. Copie `.env.example` para `.env` e preencha os valores localmente. A política pública da sua comunidade precisa estar disponível por HTTPS na implantação com Docker.
3. Com Docker Compose v2, execute na raiz do projeto.

```sh
docker compose build migrate
docker compose up -d db
docker compose run --rm --no-deps bot npm run register
docker compose up -d
docker compose logs -f bot
```

4. Quando aparecer o evento `ready`, use `/setup` em um canal de texto 18+ com a permissão **Gerenciar servidor**. Confira o painel e realize a [homologação](TESTING.md) antes de receber pessoas reais.

## Experiência

| Comando | Resultado |
| --- | --- |
| `/painel` | Mostra privadamente os controles e as três contagens. O painel permanente é mantido pelo bot no canal do setup. |
| `/perfil` | Apresenta o uso de dados. Digite ACEITO no formulário se tiver 18 anos ou mais e concordar. Escolha interesses, objetivo e modalidade nos menus. |
| `/buscar` · `/sair` | Usa a modalidade informada ou a do perfil. Uma busca vale 30 minutos. Sair também recusa um convite pendente. |
| `/conversa` | Confirma em até dois minutos, exibe as salas, oferece controles e dá acesso aos votos e avaliações por 24 horas. |
| `/matches` | Lista matches privados, permite convidar de novo, aceitar, recusar, remover e bloquear. Convites valem 15 minutos. |
| `/denunciar` · `/bloquear` | Denuncia uma conversa atual ou dos últimos 30 dias, ou impede novos encontros com uma pessoa neste servidor. |
| `/privacidade` · `/excluir-perfil` | Explica o tratamento de dados e permite excluir o perfil após confirmação. |
| `/setup` · `/admin` | Define canais, cargos, regras, estatísticas e ações de moderação. |

A sala inicial dura 20 minutos. Cada participante pode encerrar sozinho. Para adicionar uma call a uma sala de texto ou estender uma vez por dez minutos, ambos devem clicar no mesmo controle. A call e o texto são excluídos juntos. O bot nunca entra na chamada.

As DMs de serviço avisam quando há novidades. Com DMs fechadas, abra **Minha conversa** e clique em **Atualizar**. As respostas ficam no servidor em interações efêmeras. Um match precisa de dois votos positivos. O reencontro começa por texto, com novo convite e confirmação de ambos. Nenhum canal permanente é criado para o par.

## Operação

Em `/admin configurar`, os pesos seguem a ordem interesses, espera, objetivo e sorte. Use quatro inteiros separados por vírgulas somando 100. O padrão é `40,35,15,10`. É possível pausar buscas, controlar voz, extensão e avaliações e ajustar duração (6 a 120 min) e capacidade (1 a 25, padrão 10). Pausar limpa os tickets. A configuração da duração vale para novas salas.

Use `/admin cargo` com Gerenciar servidor para alterar a equipe. Consulte `/admin estatisticas` para totais e média global com ao menos cinco avaliações. No canal privado, use `/admin denuncias`, `/admin decidir` e `/admin decisoes`. As ações são suspender por 1 a 43.200 minutos, banir e liberar. Uma avaliação nunca aciona sanção automática.

**Limites da versão** · Execute uma instância. O cargo é atribuído pela comunidade após verificação adequada. O Freya não autentica documentos. Os filtros de gênero e preferências afetivas permanecem sem coleta e sem interface. A operação com pessoas reais depende de homologação e revisão das políticas e bases legais descritas em [SECURITY.md](SECURITY.md).
