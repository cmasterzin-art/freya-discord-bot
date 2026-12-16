import "dotenv/config";
import { team } from "./mode.js";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { z } from "zod";
import { database, log } from "./db.js";
import { handle } from "./discord/interactions.js";
import { Gateway } from "./discord/gateway.js";
import { tick } from "./worker.js";
import { voteKey } from "./matches.js";
async function start() {
  const token = z.string().min(20).parse(process.env.DISCORD_TOKEN);
  voteKey();
  z.enum(["team", "standard"])
    .default("standard")
    .parse(process.env.FREYA_MODE);
  if (
    !team &&
    (process.env.PRIVACY_URL || process.env.NODE_ENV === "production")
  ) {
    z.url({ protocol: /^https$/ })
      .max(512)
      .refine(
        (v) =>
          !/[()\s]/.test(v) && !new URL(v).username && !new URL(v).password,
      )
      .parse(process.env.PRIVACY_URL);
  }
  const db = database();
  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
    allowedMentions: { parse: [], repliedUser: false },
  });
  let closing = false,
    cycles = 0;
  const pending = new Set<Promise<void>>();
  const gateways = new Map<string, Gateway>();
  function track(task: Promise<void>) {
    pending.add(task);
    void task
      .catch((e) => log("task_failed", e))
      .finally(() => pending.delete(task));
  }
  async function loop() {
    try {
      const configs = await db.settings.findMany({ where: { team } });
      for (const cfg of configs) {
        if (closing) return;
        const guild = client.guilds.cache.get(cfg.guild);
        if (!guild?.available) continue;
        const api = gateways.get(cfg.guild) ?? new Gateway(guild);
        gateways.set(cfg.guild, api);
        try {
          await tick(db, cfg, api, undefined, cycles % 12 === 0);
        } catch (e) {
          log("cycle_failed", e);
        }
      }
      cycles++;
    } finally {
      if (!closing)
        setTimeout(() => {
          if (!closing) track(loop());
        }, 5000).unref();
    }
  }
  async function stop(failed = false) {
    if (closing) return;
    closing = true;
    if (failed) process.exitCode = 1;
    const timer = setTimeout(() => process.exit(1), 25000).unref();
    await Promise.allSettled([...pending]);
    await client.destroy();
    await db.$disconnect();
    clearTimeout(timer);
    log("stopped");
  }
  process.once("SIGINT", () => void stop());
  process.once("SIGTERM", () => void stop());
  process.on("unhandledRejection", (e) => {
    log("unhandled_rejection", e);
    void stop(true);
  });
  process.on("uncaughtException", (e) => {
    log("uncaught_exception", e);
    void stop(true);
  });
  client.on(Events.Error, (e) => log("discord_error", e));
  client.on(Events.ShardError, (e) => log("gateway_error", e));
  client.on(Events.GuildDelete, (g) => gateways.delete(g.id));
  client.on(Events.InteractionCreate, (i) => {
    if (!closing) track(handle(db, i));
  });
  client.once(Events.ClientReady, () => {
    log("ready");
    track(loop());
  });
  try {
    await db.$connect();
    await db.settings.count();
    await client.login(token);
  } catch (e) {
    log("startup_failed", e);
    await stop(true);
  }
}
start().catch((e) => {
  log("configuration_failed", e);
  process.exitCode = 1;
});
