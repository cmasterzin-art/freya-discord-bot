import type { Settings } from "./generated/client.js";

export const team = process.env.FREYA_MODE === "team";
export const teamInfo =
  "Ambiente da equipe. Use dados fictícios. Ao criar o perfil, você ativa os avisos da Freya por mensagem privada. Use /excluir-perfil para apagar os dados de teste.";
export function allowed(
  cfg: Settings,
  user: string,
  role: (id: string) => boolean,
) {
  if (team)
    return (
      cfg.team &&
      (cfg.testers.includes(user) || !!(cfg.testRole && role(cfg.testRole)))
    );
  return !cfg.team && !!cfg.adultRole && role(cfg.adultRole);
}
