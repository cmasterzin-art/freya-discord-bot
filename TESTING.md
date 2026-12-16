# Relatório de verificação · v0.1.0

Execução de 15/12/2026 em Windows com Node.js 26.13.1, npm 11.20.0, PostgreSQL 17.12 temporário em loopback e Vitest 4.1.12. As integrações usam o cliente Prisma real e conexões concorrentes. A fronteira com o Discord é simulada. A suíte automatizada dispensa credenciais do Discord.

| Verificação local | Resultado observado |
| --- | --- |
| Geração do cliente Prisma e aplicação das duas migrações | Sucesso |
| ESLint e TypeScript estrito sem emissão | Sucesso |
| Vitest | 48 testes aprovados em 4 arquivos |
| Build de produção com tsc | Sucesso |
| npm audit | 0 vulnerabilidades reportadas na execução |

O [histórico de CI](https://github.com/cmasterzin-art/freya-discord-bot/actions/workflows/ci.yml) fornece a execução independente em Linux com Node 24 e PostgreSQL 17, além do build Docker e das verificações de Compose. Consulte o resultado do commit específico. A máquina local não tinha Docker.

## Cobertura exercitada

- **team.test.ts** verifica os comandos globais, o acesso por participante ou cargo, o formulário sem declaração e a persistência sem aceite simulado.

- **core.test.ts** cobre combinações de modalidade, cálculo e configuração de pesos, prioridade por tempo, bloqueios, repetição, serialização de comandos, perfil e painel, consentimento, permissões de sala e acesso da equipe.
- **flows.test.ts** exercita transações concorrentes, cliques repetidos, rate limiting, capacidade, autorização do participante, cargo 18+, escopo por servidor, expiração, consentimento bilateral e encerramento. Testa os quatro resultados de votação, adulteração, convite de reencontro, denúncias, avaliações, medidas administrativas e exclusão.
- O teste de reinício usa outro cliente Prisma contra o mesmo banco com relógio controlado. O ciclo recupera a sessão, avisa uma vez e exclui o canal simulado. Falhas simuladas cobrem criação, DMs, remoção e órfãos.
- **gateway.test.ts** usa um servidor simulado no adaptador discord.js. Verifica criação e recuperação de salas em ambas as modalidades, assinatura por servidor, painel ausente e erros de acesso. Esses testes não comprovam a aceitação dos payloads pela API real.

## Reproduzir

Use um banco descartável separado. Defina DATABASE_URL e TEST_DATABASE_URL para o mesmo banco **de testes** no ambiente desse processo. O comando de migração lê a primeira variável. O teste exige a segunda, gera uma chave aleatória, cria servidores com prefixo test- e remove apenas as linhas dos servidores gerados.

```sh
npm ci
npm run generate
npm run migrate
npm run lint
npm run typecheck
npm test
npm run build
npm audit
```

Para executar apenas a suíte de componentes, use `npm test -- tests/core.test.ts tests/gateway.test.ts` após gerar o cliente.

## Verificação manual da implantação de equipe

No Discord real, a aplicação autenticou, registrou os 12 comandos globais e publicou o painel com sete botões. A API confirmou o isolamento do canal de moderação e a criação e exclusão de duas salas de verificação, uma de texto e uma de voz, sem visibilidade para @everyone. Essa verificação usou o bot e a conta proprietária nos controles de acesso. O fluxo de uma conversa com duas pessoas continua pendente.

## Homologação que exige um servidor real

Use contas adultas de teste com autorização dos participantes, dois servidores de homologação e nenhuma informação pessoal verdadeira nos campos livres.

- [ ] Registrar os comandos, instalar com as permissões mínimas e confirmar que canais comuns e pessoas sem cargo não permitem entrar na fila. Executar setup duas vezes e remover a mensagem para verificar sua republicação.
- [ ] Criar, editar e apagar o perfil em desktop e celular. Conferir os 18 interesses, avisos de privacidade e mensagens efêmeras. Simular uma conta sem o cargo usando apenas adultos.
- [ ] Verificar contadores, busca simultânea, saída e expiração com DMs abertas e fechadas. Conferir os fluxos de texto, voz e flexível, incluindo o chat da sala de voz.
- [ ] Usar uma terceira conta comum para verificar que não consegue descobrir nem entrar na sala. Conferir a exceção para administradores e o cancelamento ao remover o cargo de adulto.
- [ ] Negar consentimento para call e extensão, depois consentir bilateralmente. Encerrar unilateralmente e verificar que ambas as salas desaparecem.
- [ ] Reiniciar o processo de verdade durante confirmação, abertura e conversa. Testar aviso a cinco minutos, expiração e recuperação após falha de permissão. Conferir os limites de requisições e tempos no tamanho esperado da comunidade.
- [ ] Validar sigilo das quatro combinações de voto e ausência de notificação positiva sem reciprocidade. Testar convite, recusa, remoção e bloqueio nos dois servidores.
- [ ] Testar denúncia no canal privado, suspensão, liberação, retenção e exclusão. Revisar logs, controles de acesso, política pública, aferição de idade, backup e restauração antes da abertura.

Não foram feitos testes de carga, auditoria independente de segurança ou homologação jurídica.
