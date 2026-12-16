import { team } from "./mode.js";
import { z } from "zod";
import { check, key, type Context } from "./db.js";
import type { Profile, Settings } from "./generated/client.js";
import { goals, interests } from "./i18n/pt-BR.js";
export const mode = z.enum(["texto", "voz", "flex"]);
export const safe = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}\p{Cf}<>@]+$/u);
export const details = z.object({
  alias: safe(32),
  bio: z.union([safe(160), z.literal("")]),
  languages: z
    .string()
    .max(100)
    .transform((s) => [
      ...new Set(
        s
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(safe(24)).min(1).max(6)),
  consent: team ? z.undefined().optional() : z.literal("ACEITO"),
});
export const selection = z.union([
  z.object({ mode }),
  z.object({ goal: z.enum(goals) }),
  z.object({
    interests: z
      .array(z.enum(interests))
      .min(1)
      .max(interests.length)
      .transform((a) => [...new Set(a)]),
  }),
]);
export type Ready = Profile & {
  goal: string;
  mode: NonNullable<Profile["mode"]>;
};
export function complete(p: Profile | null | undefined): p is Ready {
  return !!(
    p?.goal &&
    (team ? p.acceptedAt === null : p.acceptedAt != null) &&
    p.mode &&
    p.interests.length &&
    p.languages.length
  );
}
export async function save(ctx: Context, user: string, input: unknown) {
  const { tx, g: guild, now: acceptedAt } = ctx;
  const { alias, bio, languages } = details.parse(input);
  const data = { alias, bio, languages, acceptedAt: team ? null : acceptedAt };
  return tx.profile.upsert({
    where: key(guild, user),
    create: { ...data, guild, user, interests: [] },
    update: data,
  });
}
export async function edit({ tx, g }: Context, user: string, input: unknown) {
  const data = selection.parse(input);
  const result = await tx.profile.updateMany({
    where: { guild: g, user },
    data,
  });
  check(result.count, "Comece em /perfil.");
  return tx.profile.findUniqueOrThrow({ where: key(g, user) });
}
export async function settings({ tx, g: guild }: Context) {
  const cfg = await tx.settings.findUnique({ where: { guild } });
  check(
    cfg && cfg.team === team,
    "A administração ainda precisa executar /setup.",
  );
  return cfg;
}
export function adminAllowed(manage: boolean, roles: string[], cfg: Settings) {
  return manage || cfg.roles.some((r) => roles.includes(r));
}
export async function eligible({ tx, g: guild, now }: Context, user: string) {
  const where = key(guild, user);
  const p = await tx.profile.findUnique({ where });
  check(complete(p), "Complete o perfil antes de buscar.");
  const restriction = await tx.restriction.findUnique({ where });
  check(
    !restriction || (restriction.until && restriction.until <= now),
    "Acesso ao matchmaking restrito.",
  );
  return p;
}
