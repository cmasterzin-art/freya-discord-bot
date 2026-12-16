import "dotenv/config";
import { REST, Routes } from "discord.js";
import { z } from "zod";
import { commands } from "./discord/commands.js";
import { log } from "./db.js";
try {
  const id = z.string().regex(/^\d{17,20}$/);
  const app = id.parse(process.env.DISCORD_CLIENT_ID);
  const guild = process.env.DISCORD_GUILD_ID;
  const rest = new REST().setToken(
    z.string().min(20).parse(process.env.DISCORD_TOKEN),
  );
  const route = guild
    ? Routes.applicationGuildCommands(app, id.parse(guild))
    : Routes.applicationCommands(app);
  await rest.put(route, {
    body: guild
      ? commands.map((c) => ({ ...c, contexts: undefined }))
      : commands,
  });
  log("commands_registered");
} catch (e) {
  log("registration_failed", e);
  process.exitCode = 1;
}
