# Arquitetura do Freya

Um processo Node.js executa o Gateway e um ciclo de trabalho. PostgreSQL é a fonte de verdade. O cliente Prisma é gerado no build. TypeScript estrito, Zod e os construtores de componentes do discord.js validam as fronteiras de entrada. Não há serviço de IA ou servidor web.

| Módulo | Responsabilidade |
| --- | --- |
| src/main.ts e register.ts | Inicialização, registro explícito, falhas globais e encerramento por sinais |
| src/discord | Definições de comandos, telas públicas e efêmeras, roteamento, administração e adaptador para a API |
| src/profiles.ts e i18n/pt-BR.ts | Perfil, autorização, catálogo, objetivos, textos recorrentes e perguntas |
| src/queue.ts e matching.ts | Tickets, reserva, elegibilidade, compatibilidade e pontuação |
| src/sessions.ts e worker.ts | Transições, recuperação, sincronização de canais, avisos e expiração |
| src/matches.ts | Voto autenticado, vínculo mútuo e convite de reencontro |
| src/moderation.ts | Avaliação, denúncia, bloqueio, restrições e exclusão |
| src/db.ts e prisma | Transação, relógio, recibos, log estruturado, esquema e migrações |

## Seleção

A consulta ordena por chegada e ID como desempate. O primeiro participante com par viável é a referência. O bot exclui perfis incompletos, indisponíveis, restritos, bloqueados nos dois sentidos, já reservados e o último parceiro de qualquer lado. A restrição de repetição persiste até ambos terem outra conversa, salvo reencontro explicitamente aceito. O idioma é informativo e não filtra candidatos. Texto e voz não se misturam sem uma escolha flexível. Dois flexíveis começam por texto e podem ativar voz depois.

Para cada candidato elegível, a pontuação é a soma dos quatro termos.

- 40 × tamanho da interseção dos interesses dividido pelo tamanho da união.
- 35 × fração de dez minutos já aguardada, limitada a um.
- 15 se os objetivos coincidirem.
- 10 × número aleatório uniforme de zero até um, sem incluir um.

O maior resultado vence. A partir de dez minutos na fila, o candidato compatível mais antigo tem prioridade sobre a pontuação. Isso impede que a falta de interesses comuns, sozinha, cause espera indefinida. O tempo não cria candidatos compatíveis nem ignora bloqueios. O ticket expira em 30 minutos e é renovado pela pessoa iniciando nova busca. As extensões de filtros usam a interface Filter. A lista extra está vazia. Os textos específicos de interações ainda precisam ser extraídos antes de lançar um segundo idioma.

## Máquina de estados

| Estado | Prazo e transição |
| --- | --- |
| PENDING | Legado (até v0.3). Desde a v0.4 o match não passa por aqui; sessões antigas expiram em dois minutos. |
| OPENING | O match consome os tickets na hora, sem confirmação: entrar na fila já é o aceite. A criação é repetível por até dois minutos. Falha persistente cancela a reserva. |
| LIVE | Duração contada da abertura efetiva. O aviso é marcado no banco. Extensão bilateral acrescenta dez minutos uma vez. A call adicional compartilha o prazo. |
| VOTING | Encerramento normal dispara exclusão e consulta privada com 24 horas. Dois votos encerram a votação. Só dois positivos criam o vínculo. |
| CLOSED | Sem votos pendentes. Os identificadores dos canais aguardam confirmação de exclusão. Bloqueios e interrupções de segurança pulam a votação. |

Todo acesso de negócio usa o ID do servidor. As operações críticas adquirem `pg_advisory_xact_lock` derivado desse ID dentro de uma transação READ COMMITTED antes de ler e gravar. Servidores diferentes podem progredir em paralelo. IDs compostos e índices únicos reforçam a exclusividade. Cada interação bem-sucedida deixa um recibo. A janela é de 12 interações por pessoa e servidor em dez segundos. O par canônico evita links duplicados. Participação, estado, prazo e autorizações são conferidos no servidor.

## Efeitos externos e recuperação

O ciclo começa no evento de prontidão e aguarda cinco segundos após cada execução. Seleciona até um novo par por servidor e por ciclo. Recarrega prazos, processa canais e avisos e atualiza painéis. A cada 12 ciclos, inclusive no primeiro, reconcilia órfãos, revê acesso às salas e limpa dados vencidos. A precisão depende de latência, volume e limites da API.

Chamadas HTTP ficam fora da transação. As salas se chamam `<@ 1> ♡ <@ 2>`, com o nome de usuário de cada pessoa (em canais de texto o Discord grava `<@ 1>-♡-<@ 2>`). A recuperação não depende do nome: uma sala criada antes de uma queda é reconhecida pelas permissões explícitas das duas pessoas, desde que seja posterior ao match. A limpeza de órfãos exige o ♡ no nome, permissões explícitas do bot e exatamente duas pessoas, e só preserva canais ligados a uma sessão ou ao par com sessão aberta. Antes de associar o canal, o processo revê a sessão. Se foi cancelada, remove o recurso. Um erro de canal inexistente equivale à exclusão concluída. Outros erros mantêm o vínculo para nova tentativa.

As DMs usam uma fila persistente com recuo exponencial limitado a 15 minutos e prazo por evento. Uma queda entre entrega e confirmação pode duplicar um aviso. O estado de negócio continua protegido por transações. Use **uma instância** porque o trabalho externo não usa eleição de líder. SIGTERM e SIGINT interrompem novas tarefas e aguardam as pendentes por até 25 segundos.
