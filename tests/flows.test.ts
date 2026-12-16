import "dotenv/config";
import { ChannelType, MessageFlags, type Interaction } from "discord.js";
import { handle } from "../src/discord/interactions.js";
import { randomBytes, randomUUID } from "node:crypto";
import { it, expect, beforeEach, afterAll, vi } from "vitest";
import {
  atomic,
  after,
  day,
  minute,
  receipt,
  database,
  type Context,
} from "../src/db.js";
import { edit, save } from "../src/profiles.js";
import { dispatch, join, leave, waiting } from "../src/queue.js";
import { confirm, control, member } from "../src/sessions.js";
import { reconnect, vote } from "../src/matches.js";
import { block, decide, erase, report, review } from "../src/moderation.js";
import { tick, type Rooms } from "../src/worker.js";
import type { Settings } from "../src/generated/client.js";
import { status, connections } from "../src/discord/private.js";
if (!process.env.TEST_DATABASE_URL)
  throw new Error(
    "Defina TEST_DATABASE_URL para um banco PostgreSQL de testes migrado.",
  );
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.VOTE_KEY = randomBytes(32).toString("hex");
const db = database();
const a = "111111111111111111",
  b = "222222222222222222";
const guilds: string[] = [];
let g: string, now: Date, cfg: Settings;
function mock() {
  return {
    authorized: vi.fn(async () => true),
    open: vi.fn<Rooms["open"]>(async (_c, _s, _p, call) =>
      call ? "voice" : "text",
    ),
    present: vi.fn(() => true),
    remove: vi.fn<Rooms["remove"]>(async () => {}),
    warn: vi.fn<Rooms["warn"]>(async () => {}),
    deliver: vi.fn<Rooms["deliver"]>(async () => {}),
    refresh: vi.fn(async () => "message"),
    orphans: vi.fn<Rooms["orphans"]>(() => []),
  };
}
let api = mock();
const run = <T>(fn: (c: Context) => Promise<T>) => atomic(db, g, fn, now);
async function create(user: string) {
  await run(async (c) => {
    await save(c, user, {
      alias: "Visitante",
      bio: "",
      languages: "pt",
      consent: "ACEITO",
    });
    await edit(c, user, { goal: "Amizade" });
    await edit(c, user, { interests: ["Arte"] });
    await edit(c, user, { mode: "texto" });
  });
}
beforeEach(async () => {
  api = mock();
  g = "test-" + randomUUID();
  guilds.push(g);
  now = new Date();
  cfg = await db.settings.create({
    data: {
      guild: g,
      panel: "panel",
      category: "cat",
      moderation: "mod",
      roles: [],
      adultRole: "adult",
    },
  });
  await Promise.all([create(a), create(b)]);
});
afterAll(async () => {
  for (const table of [
    "Receipt",
    "Notice",
    "Review",
    "Report",
    "Restriction",
    "Decision",
    "Link",
    "Block",
    "Session",
    "Ticket",
    "Profile",
    "Settings",
  ]) {
    // Fixed identifiers, only random per-suite test guilds.
    await db.$executeRawUnsafe(
      'DELETE FROM "' + table + '" WHERE guild = ANY($1::text[])',
      guilds,
    );
  }
  await db.$disconnect();
});
const cycle = () => tick(db, cfg, api, now);
function button(customId: string, nsfw = true, adult = true) {
  const channel = {
    type: ChannelType.GuildText,
    nsfw,
    permissionsFor: () => ({ has: () => true }),
  };
  return {
    guildId: g,
    id: randomUUID(),
    customId,
    user: { id: a, bot: false },
    member: {
      roles: { cache: new Set(adult ? ["adult"] : []) },
      pending: false,
      isCommunicationDisabled: () => false,
    },
    channel,
    guild: { channels: { cache: new Map([["panel", channel]]) } },
    inCachedGuild: () => true,
    isButton: () => true,
    isModalSubmit: () => false,
    isChatInputCommand: () => false,
    isStringSelectMenu: () => false,
    deferred: true,
    deferReply: vi.fn(),
    editReply: vi.fn(),
  };
}
it("aceita canal comum, exige o cargo 18+ e responde em privado", async () => {
  for (const i of [button("join:texto", true, false)]) {
    await handle(db, i as unknown as Interaction);
    expect(i.deferReply).toHaveBeenCalledWith({
      flags: MessageFlags.Ephemeral,
    });
    expect(await run(waiting)).toHaveLength(0);
  }
  const i = button("join:texto", false);
  await handle(db, i as unknown as Interaction);
  expect(i.editReply.mock.calls[0]?.[0].embeds[0].toJSON().title).toContain(
    "Procurando",
  );
  expect(await run(waiting)).toHaveLength(1);
});
it("cancela e limpa a sala após perda da autorização", async () => {
  const s = await live();
  api.authorized.mockResolvedValue(false);
  await tick(db, cfg, api, now, true);
  expect((await run((c) => member(c, s.id, a))).phase).toBe("CLOSED");
  expect(api.remove).toHaveBeenCalledWith("text");
});
it("abre a sala direto após o match, sem pedir confirmação", async () => {
  const s = await pending();
  expect(s.phase).toBe("OPENING");
  expect(s.accepted.sort()).toEqual([a, b].sort());
  expect(await run(waiting)).toHaveLength(0);
  expect(await db.notice.count({ where: { guild: g, kind: "pending" } })).toBe(
    0,
  );
  await cycle();
  expect(api.open).toHaveBeenCalledTimes(1);
  expect((await run((c) => member(c, s.id, a))).phase).toBe("LIVE");
});
it("abre uma conversa de voz desde o início na fila flexível", async () => {
  await run((c) => join(c, a, "voz"));
  await run((c) => join(c, b, "flex"));
  const s = await run(dispatch);
  expect(s?.mode).toBe("voz");
  await cycle();
  expect(api.open.mock.calls[0]?.[1].mode).toBe("voz");
});
it("falha sem revelar um voto adulterado", async () => {
  const id = await done();
  await run((c) => vote(c, a, id, true));
  await db.session.update({
    where: { guild: g, id },
    data: { voteA: randomBytes(29).toString("base64") },
  });
  await expect(run((c) => vote(c, b, id, true))).rejects.toThrow();
  expect(await db.link.count({ where: { guild: g } })).toBe(0);
});
it("página de denúncias mantém a última conversa enquanto há outra ativa", async () => {
  await done();
  await create("c");
  await run((c) => join(c, a, "texto"));
  await run((c) => join(c, "c", "texto"));
  await run(dispatch);
  await cycle();
  const history = await run((c) => status(c, a, 1, true));
  expect(history.embeds[0]?.toJSON().description).toContain(b);
});
async function pending() {
  await Promise.all([
    run((c) => join(c, a, "flex")),
    run((c) => join(c, b, "texto")),
  ]);
  return (await run(dispatch))!;
}
async function opening() {
  return (await pending()).id;
}
async function live() {
  const id = await opening();
  await cycle();
  return run((c) => member(c, id, a));
}
async function done() {
  const s = await live();
  await run((c) => control(c, b, s.id, "end"));
  return s.id;
}
it("forma todos os pares possíveis no mesmo ciclo", async () => {
  await create("c");
  await create("d");
  for (const u of [a, b, "c", "d"]) await run((c) => join(c, u, "texto"));
  await cycle();
  expect(
    await db.session.count({
      where: { guild: g, phase: { in: ["OPENING", "LIVE"] } },
    }),
  ).toBe(2);
  expect(await run(waiting)).toHaveLength(0);
});
it("serializa entradas duplicadas e workers concorrentes", async () => {
  const results = await Promise.allSettled(
    [a, a, b, b].map((u) => run((c) => join(c, u, "flex"))),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
  await Promise.all([run(dispatch), run(dispatch), run(dispatch)]);
  expect(await db.session.count({ where: { guild: g } })).toBe(1);
  expect(await run(waiting)).toHaveLength(0);
});
it("retira ticket e respeita capacidade de salas", async () => {
  await pending();
  await create("c");
  await create("d");
  await db.settings.update({ where: { guild: g }, data: { capacity: 1 } });
  await run((c) => join(c, "c", "voz"));
  await run((c) => join(c, "d", "flex"));
  expect(await run(dispatch)).toBeUndefined();
  await run((c) => leave(c, "d"));
  expect(await run(waiting)).toHaveLength(1);
});
it("impede reutilizar uma interação e limita rajadas", async () => {
  const hit = (i: number) => run((c) => receipt(c, a, g + i));
  await hit(0);
  await expect(hit(0)).rejects.toThrow("processada");
  for (let i = 1; i < 12; i++) await hit(i);
  await expect(hit(12)).rejects.toThrow("Aguarde");
});
it("encerra a abertura que não conclui no prazo", async () => {
  const s = await pending();
  now = after(now, 3 * minute);
  await cycle();
  expect(api.open).not.toHaveBeenCalled();
  expect((await run((c) => member(c, s.id, a))).phase).toBe("CLOSED");
});
it("nega terceiro e servidor diferente", async () => {
  const s = await pending();
  await expect(run((c) => confirm(c, "c", s.id, true))).rejects.toThrow();
  await expect(
    atomic(db, "other", (c) => member(c, s.id, a)),
  ).rejects.toThrow();
  await expect(
    atomic(db, "other", (c) => join(c, a, "texto")),
  ).rejects.toThrow();
});
it("exige consentimento duplo para extensão e voz e impede repetir", async () => {
  const s = await live();
  for (const op of ["extend", "voice"] as const) {
    await run((c) => control(c, a, s.id, op));
    await expect(run((c) => control(c, a, s.id, op))).rejects.toThrow();
    await cycle();
    expect(api.open).toHaveBeenCalledTimes(1);
    await run((c) => control(c, b, s.id, op));
  }
  await cycle();
  const updated = await run((c) => member(c, s.id, a));
  expect(updated.call).toBe("voice");
  expect(+updated.phaseEnd - +s.phaseEnd).toEqual(10 * minute);
  await expect(run((c) => control(c, a, s.id, "extend"))).rejects.toThrow();
  await run((c) => control(c, a, s.id, "end"));
  await cycle();
  expect(api.remove).toHaveBeenCalledTimes(2);
});
it("recarrega o banco após reinício, avisa uma vez, expira e apaga", async () => {
  const s = await live();
  now = after(now, 15 * minute);
  const second = database();
  try {
    await tick(second, cfg, api, now);
    await tick(second, cfg, api, now);
    expect(api.warn).toHaveBeenCalledTimes(1);
    now = after(now, 5 * minute);
    await tick(second, cfg, api, now);
    expect(api.remove).toHaveBeenCalledWith("text");
    expect((await run((c) => member(c, s.id, a))).phase).toBe("VOTING");
  } finally {
    await second.$disconnect();
  }
});
it("repete falhas da API ao abrir, enviar DM e excluir sem perder estado", async () => {
  const id = await opening();
  api.open.mockRejectedValueOnce(new Error("503"));
  await cycle();
  expect((await run((c) => member(c, id, a))).phase).toBe("OPENING");
  api.deliver.mockRejectedValueOnce(new Error("DM"));
  await cycle();
  expect(await db.notice.count({ where: { guild: g } })).toBe(1);
  now = after(now, minute);
  await cycle();
  expect(await db.notice.count({ where: { guild: g } })).toBe(0);
  await run((c) => control(c, a, id, "end"));
  api.remove.mockRejectedValueOnce(new Error("503"));
  await cycle();
  expect((await run((c) => member(c, id, a))).room).toBe("text");
  await cycle();
  expect((await run((c) => member(c, id, a))).room).toBeNull();
});
it("reconcilia canais órfãos sem apagar a sala ativa", async () => {
  const s = await live();
  api.orphans.mockReturnValue([
    { id: "bad", a: "333333333333333333", b: "444444444444444444" },
    { id: "text", a, b },
    { id: "pending", a: s.a, b: s.b },
  ]);
  await tick(db, cfg, api, now, true);
  expect(api.remove.mock.calls).toEqual([["bad"]]);
});
it.each([
  [true, true, 1],
  [false, true, 0],
  [true, false, 0],
  [false, false, 0],
] as const)("votos privados %s e %s", async (x, y, total) => {
  const id = await done();
  const answer = await run((c) => vote(c, a, id, x));
  expect((await run((c) => member(c, id, a))).voteA?.length).toBe(40);
  await expect(run((c) => vote(c, a, id, !x))).rejects.toThrow();
  expect(await run((c) => vote(c, b, id, y))).toBe(answer);
  expect(await db.link.count({ where: { guild: g } })).toBe(total);
  expect(await db.notice.count({ where: { guild: g, kind: "matched" } })).toBe(
    total * 2,
  );
  expect((await run((c) => member(c, id, a))).voteA).toBeNull();
});
it("suporta votos simultâneos e novo convite só pelo outro participante", async () => {
  const id = await done();
  await Promise.all([a, b].map((u) => run((c) => vote(c, u, id, true))));
  await run((c) => reconnect(c, a, b, "invite"));
  await expect(run((c) => reconnect(c, a, b, "accept"))).rejects.toThrow();
  expect((await run((c) => connections(c, b, 0))).components).toHaveLength(1);
  await run((c) => reconnect(c, b, a, "accept"));
  expect(
    await db.session.count({ where: { guild: g, phase: "OPENING" } }),
  ).toBe(1);
});
it("expira voto unilateral e permite reencontro imediato", async () => {
  const id = await done();
  await run((c) => vote(c, b, id, true));
  now = after(now, day);
  await cycle();
  expect((await run((c) => member(c, id, a))).voteB).toBeNull();
  await expect(run((c) => vote(c, a, id, true))).rejects.toThrow();
  expect((await pending())?.phase).toBe("OPENING");
});
it("persiste bloqueios e interrompe sessões", async () => {
  const s = await live();
  await run((c) => block(c, b, a));
  await cycle();
  expect((await run((c) => member(c, s.id, a))).phase).toBe("CLOSED");
  expect(api.remove).toHaveBeenCalled();
  await db.profile.updateMany({
    where: { guild: g },
    data: { lastPartner: null },
  });
  expect(await pending()).toBeUndefined();
});
it("limita denúncias e avaliações sem punir automaticamente", async () => {
  const id = await done();
  const rate = () =>
    run((c) =>
      review(c, a, id, { stars: 1, respectful: "não", behavior: "Ofensa" }),
    );
  const flag = () => run((c) => report(c, a, id, "Assédio"));
  await rate();
  await flag();
  await expect(rate()).rejects.toThrow();
  await expect(flag()).rejects.toThrow();
  await expect(
    run((c) => report(c, "outsider", id, "Abuso")),
  ).rejects.toThrow();
  expect(await db.restriction.count({ where: { guild: g } })).toBe(0);
  expect(
    (await run((c) => status(c, a, 0))).components[0]?.toJSON().components,
  ).toHaveLength(5);
});
it("impõe suspensão temporária e banimento com auditoria", async () => {
  await run((c) => decide(c, "staff", b, "suspender", "Conduta", 5));
  await expect(run((c) => join(c, b, "flex"))).rejects.toThrow();
  now = after(now, 6 * minute);
  await run((c) => join(c, b, "flex"));
  await run((c) => decide(c, "staff", b, "banir", "Reincidência", 0));
  expect(await run(waiting)).toHaveLength(0);
  await expect(run((c) => join(c, b, "flex"))).rejects.toThrow();
  expect(await db.decision.count({ where: { guild: g } })).toBe(2);
});
it("apaga perfil, interrompe a sala e mantém a exclusão pendente até confirmação", async () => {
  await live();
  await run((c) => erase(c, a));
  await cycle();
  expect(api.remove).toHaveBeenCalledWith("text");
  expect(await db.profile.count({ where: { guild: g, user: a } })).toBe(0);
  expect(await db.session.count({ where: { guild: g, a } })).toBe(0);
});
