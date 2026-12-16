export const interests = [
  "Jogos",
  "Música",
  "Filmes",
  "Séries",
  "Livros",
  "Pets",
  "Viagens",
  "Academia",
  "Arte",
  "Tecnologia",
  "Filosofia",
  "História",
  "Ciência",
  "Esportes",
  "Culinária",
  "Idiomas",
  "Instrumentos musicais",
  "Anime e mangá",
] as const;
export const goals = [
  "Amizade",
  "Relacionamento",
  "Conversa casual",
  "Jogos",
  "Prática de idiomas",
] as const;
export const modes = {
  texto: "Texto",
  voz: "Voz",
  flex: "Qualquer modalidade",
};
export const topics = [
  "Que música você colocaria para tocar numa viagem sem destino?",
  "Qual foi a última coisa que você aprendeu só por curiosidade?",
  "Se pudesse passar uma tarde em qualquer universo de ficção, qual seria?",
  "Que hobby você ensinaria para alguém em dez minutos?",
  "Que lugar da sua cidade merece uma visita?",
  "O que fez você rir esta semana?",
];
export const copy = {
  title: "Freya",
  description:
    "Uma conversa pode mudar tudo. Encontre alguém, descubra interesses em comum e deixe a conexão acontecer.",
  vote: "Gostaria de continuar conversando com essa pessoa?",
  matched: "Deu match! Vocês dois gostariam de continuar conversando.",
  pending: "Há uma conexão disponível. Confirme sua presença em até 2 minutos.",
  live: "Encontramos alguém para você! Sua sala já está aberta. Abra **Minha conversa** no painel para entrar.",
  invite:
    "Você recebeu um convite para conversar de novo. Abra Minhas conexões.",
  privacy:
    "Somente para maiores de 18 anos. O Freya usa ID, perfil, fila e escolhas neste servidor para aproximar participantes, entregar mensagens privadas de serviço e manter a segurança. A outra pessoa verá sua conta, apelido, bio e interesses em comum. A equipe pode consultar denúncias. Não gravamos voz nem lemos o conteúdo das conversas. Não envie dados sensíveis. Votos são cifrados e apagados ao concluir ou em 24 h. Histórico e avaliações duram até 30 dias. Denúncias e decisões duram até 180 dias. Perfil e matches ficam até a exclusão. Bloqueios e sanções podem persistir por segurança. Use /perfil para corrigir, /excluir-perfil para revogar e apagar, e procure a administração para acesso, revisão ou outros direitos. Consulte a política do servidor antes de aceitar." +
    (process.env.PRIVACY_URL
      ? "\n\n[Política de privacidade](" + process.env.PRIVACY_URL + ")"
      : ""),
};
