# Histórico de versões

## v0.5.0 · 16 de dezembro de 2026

- **Reencontros liberados:** quem está na fila é pareado com quem estiver lá, mesmo que já tenham conversado antes. Sai a regra de "último parceiro".
- **Mascote:** a foto do bot agora é a Freya em 2D (tranças loiras, coroa de flores, manto de penas de falcão e o colar Brísingamen).
- **Auditoria e correções:**
  - O worker forma todos os pares possíveis a cada ciclo (antes, um par a cada 5 segundos).
  - A avaliação aceita "Sim", "nao", "S", "N" e variações; antes só "sim" ou "não" exatos.
  - Vírgulas sobrando no campo de idiomas não invalidam mais o perfil.
  - O aceite de um convite de reencontro não fala mais em "confirmar disponibilidade".
  - Dependências de produção sem vulnerabilidades conhecidas (`npm audit`).

## v0.4.2 · 15 de dezembro de 2026

- **Salas com o @ das pessoas:** `<@ 1> ♡ <@ 2>`, usando o nome de usuário do Discord (texto: `ana-♡-bia`; voz: `ana ♡ bia`). A recuperação de salas passou a usar as permissões das duas pessoas, e não o nome.
- **Sem avisos de "ambiente de testes":** painel, perfil e privacidade deixam de mencionar testes.
- **Foto da Freya:** coração alado (o manto de penas de falcão da deusa) com a runa ᚠ, em `assets/avatar.png`. Ela aparece como miniatura no painel e nas boas-vindas da sala.

## v0.4.1 · 15 de dezembro de 2026

- **Sem exigência de canal 18+:** painel, moderação, salas e comandos funcionam em canais comuns, em qualquer modo. No modo padrão, o cargo de adulto continua sendo exigido.

## v0.4.0 · 15 de dezembro de 2026

- **Acesso livre no modo de equipe:** qualquer membro do servidor de testes usa todas as funções. Saem a lista de testadores, o cargo de teste e o subcomando `/admin testador`.
- **Sem pendência de aceite:** entrar na fila já é o aceite. Ao encontrar alguém, a sessão nasce confirmada pelos dois e a sala abre direto. Reconexões aceitas também abrem direto.
- **Nome das salas:** `<id do Discord 1> ♡ <id do Discord 2>` (texto: `id1-♡-id2`; voz: `id1 ♡ id2`). A recuperação de salas órfãs passou a usar o par de participantes.
- **Visual renovado:** paleta própria, emojis em todos os botões, painel com passo a passo e contadores, perfil em campos com checklist, boas-vindas com menção às duas pessoas, avisos, DMs e erros em embeds coloridos.

## Após v0.1.0 · Testes internos

- Novo modo opcional de equipe com cadastro simplificado, lista de testadores e cargo de teste por servidor.
- O ambiente de ensaio dispensa o endereço de política pública e registra os perfis com aceite nulo. Os controles da modalidade padrão continuam disponíveis.
- Testes automatizados específicos para a equipe e migração compatível com os registros anteriores.

## v0.1.0 · 15 de dezembro de 2026

- Primeira versão privada, com 12 comandos, painel permanente, perfis e 18 interesses.
- Filas de texto, voz e flexível, seleção ponderada, prioridade por espera, confirmação bilateral e limite por servidor.
- Salas temporárias com recuperação por prazo persistido, extensão, call e controles de segurança.
- Votos cifrados, conexões privadas, reencontros, avaliações, denúncias e decisões administrativas.
- PostgreSQL, migrações Prisma, testes de integração com Vitest, Docker Compose e GitHub Actions.

A versão corresponde ao código para configuração e homologação. Veja [Testes](TESTING.md) para o escopo verificado e as verificações que exigem Discord real.
