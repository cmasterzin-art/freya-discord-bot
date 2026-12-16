import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { Settings } from "../src/generated/client.js";
import "dotenv/config";
vi.stubEnv("FREYA_MODE", "team");
const { commands } = await import("../src/discord/commands.js");
const { profileModal, profileView, panel } =
  await import("../src/discord/views.js");
const { allowed } = await import("../src/mode.js");
const { save, complete, edit } = await import("../src/profiles.js");
const cfg = {
  team: true,
  testers: ["owner"],
  testRole: "staff",
  enabled: true,
  voice: true,
} as Settings;
it("libera todos os membros do servidor de testes, sem lista de testadores", () => {
  expect(allowed(cfg, "owner", () => false)).toBe(true);
  expect(allowed(cfg, "other", () => false)).toBe(true);
  expect(allowed({ ...cfg, testers: [] }, "other", () => false)).toBe(true);
  expect(allowed({ ...cfg, team: false }, "owner", () => true)).toBe(false);
});
it("remove autodeclaração e texto de aceite das telas internas", () => {
  expect(profileModal(null).toJSON().components).toHaveLength(3);
  expect(
    JSON.stringify([
      profileModal(null),
      profileView(null),
      panel(cfg, [1, 0, 1]),
    ]),
  ).not.toMatch(/ACEITO|18\+|maioridade/);
});
it("registra comandos sem gestão de testadores nem cargo de acesso", () => {
  expect(commands).toHaveLength(12);
  expect(
    commands.every(
      (c) =>
        c.nsfw === false && c.contexts?.length === 1 && c.contexts[0] === 0,
    ),
  ).toBe(true);
  const setup = commands.find((c) => c.name === "setup")?.options ?? [];
  expect(
    setup.some((o) => o.name === "testadores" || o.name === "adultos"),
  ).toBe(false);
  expect(
    commands
      .find((c) => c.name === "admin")
      ?.options?.some((o) => o.name === "testador"),
  ).toBe(false);
});
it("salva o perfil de teste sem produzir um registro falso de consentimento", async () => {
  if (!process.env.TEST_DATABASE_URL)
    throw Error("Configure TEST_DATABASE_URL");
  vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
  const { atomic, database } = await import("../src/db.js");
  const db = database();
  const guild = "test-" + randomUUID();
  try {
    await atomic(db, guild, async (ctx) => {
      const p = await save(ctx, "owner", {
        alias: "Teste",
        bio: "",
        languages: "pt",
      });
      expect(p.acceptedAt).toBeNull();
      await edit(ctx, "owner", { mode: "texto" });
      await edit(ctx, "owner", { goal: "Amizade" });
      const final = await edit(ctx, "owner", { interests: ["Arte"] });
      expect(complete(final)).toBe(true);
      expect(complete({ ...final, acceptedAt: new Date() })).toBe(false);
    });
  } finally {
    await db.profile.deleteMany({ where: { guild } });
    await db.$disconnect();
  }
});
