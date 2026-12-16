import { describe, it, expect } from "vitest";
import { choose, compatible, score, type Candidate } from "../src/matching.js";
import { after, minute } from "../src/db.js";
import { adminAllowed, details } from "../src/profiles.js";
import { feedback } from "../src/moderation.js";
import { commands } from "../src/discord/commands.js";
import { weights } from "../src/discord/admin.js";
import { permissions } from "../src/discord/gateway.js";
import { panel, profileModal, profileView } from "../src/discord/views.js";
import { PermissionFlagsBits as P } from "discord.js";
import type { Session, Settings } from "../src/generated/client.js";
const now = new Date(),
  w = [40, 35, 15, 10];
function person(user: string, wait = 0, interest = "Arte"): Candidate {
  const guild = "g";
  return {
    guild,
    user,
    mode: "flex",
    joined: after(now, -wait * minute),
    expires: after(now, minute),
    profile: {
      guild,
      user,
      alias: user,
      bio: "",
      languages: ["pt"],
      goal: "Amizade",
      interests: [interest],
      lastPartner: null,
      mode: "texto",
      acceptedAt: now,
    },
  };
}
const a = person("a", 15),
  b = person("b", 12, "Jogos"),
  c = person("c");
const cfg = { roles: ["mod"], enabled: true, voice: true } as Settings;
describe("seleção", () => {
  it.each([
    ["flex", "flex", "texto"],
    ["voz", "flex", "voz"],
    ["texto", "voz", null],
    ["flex", "texto", "texto"],
    ["voz", "voz", "voz"],
  ] as const)("combina %s e %s", (x, y, expected) =>
    expect(compatible(x, y, true)).toBe(expected),
  );
  it("respeita voz desativada", () =>
    expect(compatible("voz", "flex", false)).toBeNull());
  it("aplica os quatro pesos e aceita configuração", () => {
    expect(score(a, c, now, w, () => 0.5)).toBe(60);
    expect(score(a, b, now, [0, 100, 0, 0])).toBe(100);
    expect(weights.parse("40,35,15,10")).toEqual(w);
    expect(weights.safeParse("100,1,1,1").success).toBe(false);
  });
  it("prioriza a espera mesmo sem afinidade", () =>
    expect(choose([a, b, c], new Set(), true, w, now)?.right).toEqual(b));
  it("seleciona por afinidade antes do limite", () =>
    expect(
      choose([a, person("d", 1, "Pets"), c], new Set(), true, w, now)?.right,
    ).toEqual(c));
  it("ignora bloqueios em qualquer direção e permite reencontros", () => {
    expect(choose([a, b], new Set(["b:a"]), true, w, now)).toBeUndefined();
    const x = person("x");
    x.profile.lastPartner = a.user;
    expect(choose([a, x], new Set(), true, w, now)?.right).toEqual(x);
  });
});
describe("componentes e autorização", () => {
  it("serializa os 12 comandos de servidor sem exigir canal 18+", () => {
    expect(commands).toHaveLength(12);
    expect(
      commands.every(
        (x) => !x.nsfw && x.contexts?.length === 1 && x.contexts[0] === 0,
      ),
    ).toBe(true);
  });
  it("serializa painel, perfil, seletores e modal", () => {
    const p = panel(cfg, [1, 2, 3]);
    expect(p.embeds[0]?.toJSON().fields?.[1]?.value).toContain("2");
    expect(p.components.flatMap((r) => r.toJSON().components)).toHaveLength(7);
    expect(profileModal(null).toJSON().components).toHaveLength(4);
    expect(
      profileView(a.profile).components.map((r) => r.toJSON()),
    ).toHaveLength(4);
  });
  it("aceita sim e não em qualquer grafia na avaliação", () => {
    for (const [v, r] of [
      ["Sim", "sim"],
      [" S ", "sim"],
      ["nao", "não"],
      ["NÃO", "não"],
      ["n", "não"],
    ])
      expect(
        feedback.parse({ stars: "5", respectful: v, behavior: "" }).respectful,
      ).toBe(r);
    expect(
      feedback.safeParse({ stars: "5", respectful: "talvez", behavior: "" })
        .success,
    ).toBe(false);
  });
  it("exige aceite e impede menções", () => {
    const form = {
      alias: "Ana",
      bio: "",
      languages: "pt, en",
      consent: "ACEITO",
    };
    expect(details.parse(form).languages).toEqual(["pt", "en"]);
    expect(
      details.parse({ ...form, languages: "pt, en, , pt," }).languages,
    ).toEqual(["pt", "en"]);
    expect(details.safeParse({ ...form, languages: " , " }).success).toBe(
      false,
    );
    expect(details.safeParse({ ...form, consent: "" }).success).toBe(false);
    expect(details.safeParse({ ...form, bio: "@here" }).success).toBe(false);
  });
  it("limita permissões aos dois usuários e ao bot", () => {
    const rules = permissions("g", "bot", { a: "a", b: "b" } as Session, true);
    expect(rules.map((r) => r.id)).toEqual(["g", "bot", "a", "b"]);
    expect(rules[0]?.deny).toContain(P.ViewChannel);
    expect(rules[2]?.allow).toContain(P.Connect);
    expect(rules[2]?.allow).not.toContain(P.ManageChannels);
    for (const r of rules)
      expect([...(r.allow ?? []), ...(r.deny ?? [])]).not.toContain(
        P.ManageRoles,
      );
  });
  it("nega privilégios sem o cargo do servidor", () => {
    expect(adminAllowed(false, ["outro"], cfg)).toBe(false);
    expect(adminAllowed(false, ["mod"], cfg)).toBe(true);
    expect(adminAllowed(true, [], cfg)).toBe(true);
  });
});
