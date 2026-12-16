# Segurança e privacidade

## Antes de operar com participantes reais

Esta é uma implementação técnica para homologação. A configuração do servidor, a política pública e as práticas de operação fazem parte da proteção. Esta revisão de 15/12/2026 não constitui parecer jurídico nem aprovação do Discord.

- As [Diretrizes da Comunidade](https://discord.com/guidelines) proíbem espaços que facilitem encontros entre adolescentes. Use uma comunidade adulta, restrição etária nativa, comandos marcados 18+, cargo atribuído após aferição e confirmação explícita no perfil. Siga as [regras de comandos restritos](https://support.discord.com/hc/en-us/articles/10123937946007-Age-Restricted-Commands). Não permita conteúdo sexual explícito ou assédio. A classificação é uma barreira de acesso.
- A [orientação da ANPD sobre aferição de idade](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-guia-sobre-mecanismos-de-afericao-de-idade-e-estende-prazo-para-plataformas-se-adaptarem-a-implantacao-dessas-solucoes) explica os limites da autodeclaração. Avalie a aplicabilidade do [ECA Digital](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15211.htm) e a suficiência dos sinais de idade da plataforma para o risco do serviço. O bot desconhece a idade civil. A comunidade deve definir e auditar o processo de conceder e revogar o cargo. Não peça documentos em mensagens.
- A [Política de Desenvolvedores](https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy), em especial os itens 5, 15 e 16, restringe contato sem autorização e uso de dados da API para criação de perfis e análise de relações. O Freya só usa escolhas fornecidas para esta finalidade. Não infere identidade, afinidades ou reputação a partir de conversas, servidores ou atividade. Como as escolhas também chegam pela API, confirme com o Discord a admissibilidade do pareamento e da persistência dos vínculos antes do lançamento. Consentimento por si só não afasta essa restrição. Mantenha gênero e preferências afetivas desativados e sem coleta.
- Os [Termos de Desenvolvedores, seção 5](https://support-dev.discord.com/hc/en-us/articles/8562894815383-Discord-Developer-Terms-of-Service) tratam de aviso público, eliminação, segurança e incidentes. Publique a política do operador e mantenha o mesmo link no Portal e em PRIVACY_URL. Configure criptografia de disco, banco e backups. Os votos têm proteção adicional na aplicação. O Compose sozinho não cifra o volume.
- À luz da [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm), documente finalidade, necessidade, base legal por operação, responsabilidades, fornecedores, transferências internacionais e prazos. Avalie especialmente os arts. 6º a 11, 15, 16, 18, 20, 33, 37 e 46 a 49. Ofereça contato do controlador, atendimento de direitos, revisão humana da seleção e recurso de moderação. Avalie relatório de impacto e medidas para texto livre. Não solicite informações sensíveis. Filtros técnicos de tamanho e menções não detectam todos os dados pessoais que alguém possa digitar.

## Inventário e descarte

| Dados no banco | Uso e prazo padrão |
| --- | --- |
| ID do servidor, canais, cargos e ajustes | Operação do servidor enquanto configurado |
| ID da pessoa, apelido, bio, idiomas, objetivo, interesses, modalidade, data de aceite e último par | Prestação do serviço até exclusão do perfil. O último par impede repetição e muda com a conversa seguinte. |
| Ticket, confirmação e ID de interação | Fila por até 30 min, confirmação por 2 min, recibo por cerca de 15 min |
| Participantes, horários e sala | Histórico por até 30 dias após encerramento. Falhas de exclusão mantêm o vínculo necessário à limpeza. |
| Voto individual | AES-256-GCM, nonce aleatório e contexto de servidor, sessão e participante. O primeiro voto é cifrado. O segundo é comparado em transação, ambos são descartados na conclusão ou no vencimento em 24 h. |
| Matches e convites | Vínculo até remoção, bloqueio ou exclusão. Convite por 15 min. |
| Avaliação e observação opcional | Até 30 dias, uma por pessoa e conversa, sem ranking |
| Denúncia, justificativa, envolvidos e decisão | Até 180 dias, consulta restrita, limite de uma denúncia por pessoa por conversa e dez por dia |
| Bloqueio e sanção | Bloqueio persistente. Suspensão até o vencimento, banimento até liberação. Reavalie a necessidade de retenção periodicamente. |
| Avisos de serviço | Até a entrega ou prazo do evento. Mensagens já enviadas no Discord seguem as regras da plataforma. |

Os prazos dependem da execução do processo e da disponibilidade do banco. O comando de exclusão encerra a participação, remove perfil, fila, vínculos, notificações, votos, histórico da conversa e avaliações associadas. O identificador de canal pode permanecer sem participantes até a exclusão física. Recibos temporários, denúncias, decisões e medidas de segurança seguem regras próprias. Analise pedidos de eliminação adicional de imediato. Mantenha exceções apenas quando justificadas legalmente e compatíveis com os termos aplicáveis. Se a comunidade sair do serviço, execute o descarte administrativo no banco e nos backups.

A sala mostra contas, apelidos, bios e interesses em comum. Proprietário e administradores com a permissão Administrador podem ignorar restrições de canais do Discord. Oriente a equipe e limite esses cargos. Não há acesso a áudio nem leitura das mensagens pelo Freya. Usuários ainda podem copiar o que viram. Excluir o canal não garante eliminação das cópias de terceiros.

## Práticas operacionais

- Não reutilize a aplicação de outro projeto. Separe homologação e produção. Proteja o token, a conexão do banco, o arquivo de ambiente e a chave de votos. O processo registra eventos e códigos de erro restritos, sem corpo da requisição, mensagem, votos ou IDs pessoais.
- A chave também autentica nomes de salas com contexto próprio. Para rotação programada, pause buscas, aguarde votações e limpeza, troque a chave e reinicie. A troca antecipada invalida votos em aberto e impede reconhecer órfãos antigos pela assinatura. Em exposição, priorize a revogação e revise esses registros manualmente.
- Em incidente, interrompa o tratamento afetado, restrinja o acesso, revogue credenciais, preserve evidência mínima e contate o responsável pelo servidor em privado. Avalie e efetue as comunicações necessárias ao Discord, à ANPD e às pessoas afetadas nos prazos aplicáveis. Evite divulgar dados em issues, capturas ou logs públicos.
- Para reportar uma vulnerabilidade, procure o proprietário deste repositório por canal privado. Para abuso em conversa, use Denunciar dentro do Discord e, quando necessário, a denúncia nativa da plataforma. Analise cada caso com revisão humana.
