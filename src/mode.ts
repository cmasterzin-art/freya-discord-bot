import type { Settings } from "./generated/client.js";

export const team = process.env.FREYA_MODE === "team";
export const teamInfo =
  "Ambiente de testes: todas as funções estão liberadas para quem está neste servidor. Use dados fictícios. Ao criar o perfil, você ativa os avisos da Freya por mensagem privada. Use /excluir-perfil para apagar os dados de teste.";
export function allowed(
  cfg: Settings,
  _user: string,
  role: (id: string) => boolean,
) {
  // No modo de testes o bot é liberado para todos os membros do servidor.
  if (team) return cfg.team;
  return !cfg.team && !!cfg.adultRole && role(cfg.adultRole);
}
