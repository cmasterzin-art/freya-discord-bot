# Instalação e implantação

## Ambiente interno da equipe

Use `FREYA_MODE=team` no arquivo de ambiente e um banco exclusivo para os testes. A configuração de produção e os requisitos 18+ das próximas seções referem-se ao modo padrão. A URL pública é opcional no modo interno, inclusive em Docker. O registro global requer `DISCORD_GUILD_ID` vazio. Rode as migrações antes do primeiro uso. Os dados de perfil de teste não contam como aceite. Confira [os controles da equipe](README.md#testes-privados-em-vários-servidores).

Para retornar ao modo padrão, encerre as sessões, pare o serviço, configure `FREYA_MODE=standard`, a URL pública e um banco separado. Execute migrações, registre os comandos novamente, inicie o bot e refaça o setup com o cargo apropriado. Mudar o modo não converte registros de teste em cadastros de produção.

## Aplicação e convite

1. Abra o [Discord Developer Portal](https://discord.com/developers/applications) e crie uma aplicação **Freya** dedicada. Em General Information copie o Application ID para `DISCORD_CLIENT_ID`, informe a classificação 18+, publique a política de privacidade e termos da comunidade nos respectivos campos. Mantenha os links acessíveis.
2. Em Bot, gere o token e salve em `DISCORD_TOKEN` no gerenciador de segredos ou no arquivo local protegido. Use o token do bot. Não envie o valor no chat. Deixe os intents privilegiados desligados. Não configure Interactions Endpoint URL, pois a entrega de interações usa o Gateway.
3. Em Installation, habilite a instalação no servidor (Guild Install). Escolha os escopos `bot` e `applications.commands`. Use o link fornecido pelo Discord ou o gerador OAuth2. Para instalar, uma pessoa com Gerenciar servidor escolhe a comunidade e confirma as permissões. Veja o [guia de criação de aplicativos](https://docs.discord.com/developers/quick-start/getting-started).
4. Conceda ao bot **Ver canais, Enviar mensagens, Inserir links (Embed Links), Ler histórico de mensagens, Gerenciar canais, Conectar e Falar**. A máscara combinada é 3230736. Não conceda Administrador. Conectar e Falar permitem definir essas permissões para os participantes na criação da sala. O bot não se conecta ao áudio. Veja [Create Guild Channel](https://docs.discord.com/developers/resources/guild#create-guild-channel) e [permissões](https://docs.discord.com/developers/topics/permissions).
5. Para gerar um link manual, substitua APP_ID no endereço abaixo.

```text
https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot%20applications.commands&permissions=3230736
```

## Configuração do servidor

- Use um servidor exclusivo para maiores de 18 anos. Ative os controles de idade do Discord. Crie o cargo Adulto verificado sem autoatribuição. Conceda-o somente após o processo de aferição da comunidade. O Freya não concede o cargo.
- Prepare um canal de texto restrito por idade para o painel. Negue Ver canal a @everyone e permita ao cargo adulto e ao bot. Os participantes precisam poder usar comandos de aplicativo. Deixe o envio de mensagens no painel restrito à equipe e ao bot.
- Reserve uma categoria para o bot. Garanta suas permissões e espaço para até duas salas por conexão. Não sincronize manualmente as salas temporárias com permissões públicas da categoria.
- Crie um canal de texto 18+ para a equipe com Ver canal negado explicitamente a @everyone. Autorize somente bot e cargos da equipe. O bot precisa ler e enviar. Audite outras permissões concedidas explicitamente.
- Após registrar os comandos e iniciar o serviço, execute `/setup` no canal 18+. Selecione painel, categoria, moderação, cargo de adultos e, opcionalmente, cargo da equipe. Repetir o comando redefine a lista de cargos delegados. Ajuste-a com `/admin cargo`. Ao trocar de painel, remova a mensagem antiga se ainda existir.
- A interface só responde em canais 18+ do servidor. Se um comando não aparecer, confira o escopo do registro, permissão de comandos, classificação etária, restrições da conta e propagação. Consulte [comandos restritos por idade](https://support.discord.com/hc/en-us/articles/10123937946007-Age-Restricted-Commands).

## Ambiente local

Recomenda-se Node.js 24, npm e PostgreSQL 17. Copie `.env.example` para `.env` sem sobrescrever arquivos existentes. No PowerShell, use `Copy-Item .env.example .env` em um clone novo. Preencha token e ID. Para testar em um servidor, ative o modo desenvolvedor do Discord, copie o ID do servidor em `DISCORD_GUILD_ID`. Deixe vazio para registro global.

Gere dois valores diferentes executando duas vezes, em terminal privado, o seguinte comando. Use um para `VOTE_KEY` e outro para `POSTGRES_PASSWORD`. Mantenha a chave de voto estável.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Defina `PRIVACY_URL` com o endereço HTTPS público da política. É obrigatório em produção, inclusive na imagem Docker. Não inclua credenciais, espaços ou parênteses. Um repositório privado não é um local público para essa política.

Para execução sem Docker, crie um usuário e um banco exclusivos no PostgreSQL, autorizando a aplicação a migrar o esquema. Preencha `DATABASE_URL` com a conexão real. O Prisma lê essa variável. Para testes, crie outro banco conforme [TESTING.md](TESTING.md).

```sh
git clone https://github.com/cmasterzin-art/freya-discord-bot.git
cd freya-discord-bot
# Configure .env nesta pasta antes de prosseguir
npm ci
npm run generate
npm run migrate
npm run build
npm run register
npm start
```

O registro substitui os comandos **da aplicação dedicada** no escopo selecionado. Repita após alterar definições ou mudar de escopo. Não misture registros de teste e globais no mesmo servidor sem limpar o escopo antigo. O bot registra apenas os 12 comandos do Freya.

## Hospedagem com Docker Compose

Use uma VM Linux com armazenamento criptografado, acesso administrativo restrito, Docker e Compose v2. Permita HTTPS e WebSocket de saída para o Discord. Não há porta HTTP de entrada. Use uma única réplica. Proteja o arquivo de ambiente com permissões do proprietário e não publique a saída de `docker compose config` sem mascarar segredos.

```sh
docker compose config --quiet
docker compose build migrate
docker compose up -d db
docker compose run --rm --no-deps bot npm run register
docker compose up -d
docker compose ps -a
docker compose logs --tail=50 bot
```

O serviço migrate constrói a imagem compartilhada, espera o banco e executa `prisma migrate deploy`. O contêiner de migração deve terminar com código zero. O bot usa o mesmo artefato, com usuário sem privilégios, e depende da conclusão da migração. O Compose monta a URL interna com o usuário freya e a senha hexadecimal. Não publica a porta do PostgreSQL. O volume postgres é persistente. Mudar a variável de senha não altera um volume já inicializado.

Em uma hospedagem gerenciada, use um processo de trabalho contínuo com a mesma imagem, banco externo criptografado com TLS verificado e segredos injetados. Execute `npm run migrate` como etapa de implantação antes de iniciar `node dist/main.js`. Não use um serviço que hiberna ou escala automaticamente para várias réplicas.

## Atualização e incidentes

1. Pause buscas, espere o fim das salas e verifique a fila de falhas. Faça backup cifrado do PostgreSQL e da chave, separadamente. Teste a restauração em ambiente isolado. Defina prazos de descarte também nos backups.
2. Pare o bot com `docker compose stop bot`. Atualize o checkout, reconstrua com `docker compose build migrate`, execute `docker compose run --rm migrate` e suba com `docker compose up -d`. Se os comandos mudaram, registre-os novamente.
3. Verifique `ready`, painel e permissões. Em falha de migração, mantenha as buscas pausadas e revise o banco antes de reverter para uma imagem compatível e, se necessário, restaurar o backup. Evite remover o volume.
4. Investigue `cycle_failed`, `session_sync_failed` e `orphan_failed`. Confira a categoria, limite de canais e permissões. `notice_failed` pode indicar DMs bloqueadas. A API pode atrasar a limpeza. Se necessário, restrinja a sala manualmente e confira seu identificador antes da exclusão. O bot tenta novamente enquanto houver vínculo.
5. Para desativar um servidor, aguarde a limpeza com o bot ainda presente. Remova os dados desse servidor segundo a política aplicável. O agendador não acessa servidores dos quais o bot foi removido.
