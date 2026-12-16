import { randomBytes, randomUUID } from "node:crypto";
import { it, expect, vi, beforeEach } from "vitest";
import {
  ChannelType as C,
  Collection,
  PermissionFlagsBits as P,
  type Guild,
} from "discord.js";
import { Gateway, roomName } from "../src/discord/gateway.js";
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
    send,
    messages: { edit },
  };
  const mod = {
    ...visible,
    type: C.GuildText,
    id: "m",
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
    async (opts: { name: string; type: C; nsfw: boolean }) => {
      const c = {
        ...opts,
        id: "channel",
        parentId: "cat",
        permissionOverwrites: overwrites,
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
    client: { user: { id: "bot" } },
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
    const s = { id: randomUUID(), a: "a", b: "b", mode } as Session;
    const people = ["a", "b"].map(
      (user) =>
        ({ user, alias: user, bio: "", interests: ["Arte"] }) as Profile,
    );
    await api.open(cfg, s, people, false);
    await api.open(cfg, s, people, false);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      nsfw: true,
      type: mode === "texto" ? C.GuildText : C.GuildVoice,
      parent: "cat",
      permissionOverwrites: expect.arrayContaining([
        expect.objectContaining({
          id: "g",
          deny: expect.arrayContaining([P.ViewChannel]),
        }),
      ]),
    });
    expect(api.orphans()).toEqual([{ id: "channel", session: s.id }]);
    expect(roomName("other", s.id, false)).not.toEqual(
      roomName("g", s.id, false),
    );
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
