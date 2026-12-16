import type { Mode, Ticket } from "./generated/client.js";
import type { Ready } from "./profiles.js";
import { minute } from "./db.js";
export type Candidate = Ticket & { profile: Ready };
// Extension point only. No gender or intimate preference data is collected.
export type Filter = (a: Readonly<Ready>, b: Readonly<Ready>) => boolean;
export const extraFilters: readonly Filter[] = [];
export const pair = (x: string, y: string) =>
  x < y ? { a: x, b: y } : { a: y, b: x };
export function compatible(a: Mode, b: Mode, voice: boolean): Mode | null {
  if (a !== "flex" && b !== "flex" && a !== b) return null;
  if (a === "voz" || b === "voz") return voice ? "voz" : null;
  return "texto";
}
export function common(a: string[], b: string[]) {
  return a.filter((i) => b.includes(i));
}
export function score(
  a: Candidate,
  b: Candidate,
  now: Date,
  w: number[],
  random = Math.random,
) {
  const shared =
    common(a.profile.interests, b.profile.interests).length /
    new Set([...a.profile.interests, ...b.profile.interests]).size;
  const wait = Math.min(1, Math.max(0, (+now - +b.joined) / (10 * minute)));
  const values = [
    shared,
    wait,
    Number(a.profile.goal === b.profile.goal),
    random(),
  ];
  return values.reduce((sum, v, i) => sum + v * (w[i] ?? 0), 0);
}
// Oldest feasible anchor first. After 10 minutes FIFO also overrides candidate score.
export function choose(
  queue: Candidate[],
  blocked: Set<string>,
  voice: boolean,
  w: number[],
  now: Date,
  random = Math.random,
) {
  for (const [i, a] of queue.entries()) {
    let winner: Candidate | undefined,
      best = -Infinity;
    for (const b of queue.slice(i + 1)) {
      if (
        !compatible(a.mode, b.mode, voice) ||
        a.user === b.user ||
        a.profile.lastPartner === b.user ||
        b.profile.lastPartner === a.user ||
        blocked.has(a.user + ":" + b.user) ||
        blocked.has(b.user + ":" + a.user) ||
        !extraFilters.every((f) => f(a.profile, b.profile))
      )
        continue;
      if (+now - +b.joined >= 10 * minute) {
        winner = b;
        break;
      }
      const value = score(a, b, now, w, random);
      if (value > best) {
        best = value;
        winner = b;
      }
    }
    if (winner)
      return {
        left: a,
        right: winner,
        mode: compatible(a.mode, winner.mode, voice)!,
      };
  }
}
