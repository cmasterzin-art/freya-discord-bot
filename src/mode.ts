import type { Settings } from "./generated/client.js";

export const team = process.env.FREYA_MODE === "team";
export const teamInfo =
  "Crie seu perfil para começar a conversar. Ao criar o perfil, você ativa os avisos da Freya por mensagem privada. Use /excluir-perfil quando quiser apagar seus dados.";
export function allowed(
  cfg: Settings,
  _user: string,
  role: (id: string) => boolean,
) {
  // No modo de equipe o bot é liberado para todos os membros do servidor.
  if (team) return cfg.team;
  return !cfg.team && !!cfg.adultRole && role(cfg.adultRole);
}
