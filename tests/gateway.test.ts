import { randomBytes, randomUUID } from "node:crypto";
import { it, expect, vi, beforeEach } from "vitest";
import {
  ChannelType as C,
  Collection,
  PermissionFlagsBits as P,
  type Guild,
} from "discord.js";
import { Gateway, handle, roomName } from "../src/discord/gateway.js";
import type { Session, Settings, Profile } from "../src/generated/client.js";
beforeEach(() => {
  process.env.VOTE_KEY = randomBytes(32).toString("hex");
});
const cfg = {
  guild: "g",
  category: "cat",
  panel: "p",
  moderation: "m",
  adultRole: "adult",
  enabled: true,
  voice: true,
} as Settings;
function fixture() {
  const yes = { has: () => true };
  const visible = { permissionsFor: () => yes, nsfw: true };
  const everyone = { id: "g", deny: yes, allow: { has: () => false } };
  const overwrites = {
    cache: new Collection([
      ["g", everyone],
      ["bot", { id: "bot", allow: yes, deny: yes }],
    ]),
  };
  const send = vi.fn(async () => ({ id: "new" }));
  const edit = vi.fn(async () => ({ id: "old" }));
  const panel = {
    ...visible,
    type: C.GuildText,
    id: "p",
    name: "freya",
    permissionOverwrites: { cache: new Collection() },
    send,
    messages: { edit },
  };
  const mod = {
    ...visible,
    type: C.GuildText,
    id: "m",
    name: "freya-moderacao",
    guild: { id: "g" },
    permissionOverwrites: overwrites,
  };
  const category = { ...visible, type: C.GuildCategory, id: "cat" };
  const cache = new Collection<string, unknown>([
    ["cat", category],
    ["p", panel],
    ["m", mod],
  ]);
  const create = vi.fn(
    async (opts: {
      name: string;
      type: C;
      nsfw: boolean;
      permissionOverwrites: { id: string; type: number }[];
    }) => {
      const c = {
        ...opts,
        id: "channel",
        parentId: "cat",
        createdTimestamp: Date.now(),
        permissionOverwrites: {
          cache: new Collection([
            ...overwrites.cache,
            ...opts.permissionOverwrites
              .filter((o) => o.id !== "g" && o.id !== "bot")
              .map(
                (o) =>
                  [
                    o.id,
                    { id: o.id, type: o.type, allow: yes, deny: yes },
                  ] as const,
              ),
          ]),
        },
        send,
        lastMessageId: null,
      };
      cache.set("channel", c);
      return c;
    },
  );
  const del = vi.fn();
  const guild = {
    id: "g",
    client: {
      user: { id: "bot", displayAvatarURL: () => "https://cdn.example/a.png" },
      users: {
        fetch: async (id: string) => ({
          username: id.startsWith("1") ? "Ana.Silva" : "joão_2",
        }),
      },
    },
    channels: { cache, create, delete: del },
    members: {
      me: { permissions: yes },
      fetch: async () => ({
        roles: { cache: new Set(["adult"]) },
        user: { bot: false },
        isCommunicationDisabled: () => false,
      }),
    },
  };
  return {
    api: new Gateway(guild as unknown as Guild),
    send,
    edit,
    create,
    del,
    cache,
  };
}
it.each(["texto", "voz"])(
  "cria e recupera a mesma sala privada de %s",
  async (mode) => {
    const { api, create } = fixture();
    const a = "111111111111111111",
      b = "222222222222222222";
    const s = {
      id: randomUUID(),
      a,
      b,
      mode,
      readyAt: new Date(Date.now() - 1000),
    } as Session;
    const people = [a, b].map(
      (user) =>
        ({ user, alias: user, bio: "", interests: ["Arte"] }) as Profile,
    );
    await api.open(cfg, s, people, false);
    await api.open(cfg, s, people, false);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      name: mode === "texto" ? "ana.silva-♡-joao_2" : "ana.silva ♡ joao_2",
      nsfw: false,
      type: mode === "texto" ? C.GuildText : C.GuildVoice,
      parent: "cat",
      permissionOverwrites: expect.arrayContaining([
        expect.objectContaining({
          id: "g",
          deny: expect.arrayContaining([P.ViewChannel]),
        }),
      ]),
    });
    expect(api.orphans()).toEqual([{ id: "channel", a, b }]);
    expect(roomName("ana", "bia", false)).toBe("ana-♡-bia");
    expect(roomName("ana", "bia", true)).toBe("ana ♡ bia");
    expect(handle("!!!", "123")).toBe("123");
  },
);
it("republica o painel removido mas não duplica após erro de acesso", async () => {
  const { api, edit, send } = fixture();
  edit.mockRejectedValueOnce({ code: 10008 });
  expect(await api.refresh({ ...cfg, message: "deleted" }, [0, 1, 2])).toBe(
    "new",
  );
  edit.mockRejectedValueOnce({ code: 50013 });
  await expect(
    api.refresh({ ...cfg, message: "other" }, [0, 1, 2]),
  ).rejects.toMatchObject({ code: 50013 });
  expect(send).toHaveBeenCalledTimes(1);
});
it("considera canal ausente excluído e propaga perda de permissão", async () => {
  const { api, del } = fixture();
  del
    .mockRejectedValueOnce({ code: 10003 })
    .mockRejectedValueOnce({ code: 50013 });
  await expect(api.remove("old")).resolves.toBeUndefined();
  await expect(api.remove("forbidden")).rejects.toMatchObject({ code: 50013 });
});
