import { readFileSync } from "node:fs";
import path from "node:path";
import type { PatchContext } from "@/lib/patches";
import type { PlayerProfile } from "@/lib/aggregate";
import type { PlayerRank } from "@/lib/playerRatings";
import { frozenFileName, frozenPlayerKey } from "@/lib/frozenKeys";

/**
 * Le site figé : les pages lisent data/frozen/ au lieu de Supabase.
 *
 * Depuis décembre 2026, plus aucun match n'arrive (clé Riot expirée) et le site
 * est gardé en ligne comme vitrine. Ce qu'il affiche a été exporté une fois par
 * scripts/freeze.ts ; avec MAR_FROZEN=1, aucune page ne touche plus la base, ce
 * qui permet de fermer le projet Supabase et de repasser Vercel en Hobby.
 *
 * Lecture synchrone et mise en mémoire par instance : les fichiers sont petits
 * (un snapshot par page) sauf players.json (~7 Mo), lu une fois par instance.
 */
export const FROZEN = process.env.MAR_FROZEN === "1";

const DIR = path.join(process.cwd(), "data", "frozen");

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(path.join(DIR, file), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** null quand le snapshot n'existe pas (patch ou champion inconnu). */
export function frozenSnapshot(key: string): unknown | null {
  return readJson(path.join("snapshots", frozenFileName(key)));
}

export function frozenPatches(): PatchContext {
  const patches = readJson<PatchContext>("patches.json");
  if (!patches) throw new Error("data/frozen/patches.json absent : relancer scripts/freeze.ts");
  return patches;
}

export type FrozenPlayer = {
  riotId: string;
  puuid: string;
  profile: PlayerProfile;
  rank: PlayerRank | null;
};

let players: Record<string, FrozenPlayer> | null = null;

function allPlayers(): Record<string, FrozenPlayer> {
  players ??= readJson<Record<string, FrozenPlayer>>("players.json") ?? {};
  return players;
}

export function frozenPlayer(riotId: string): FrozenPlayer | null {
  return allPlayers()[frozenPlayerKey(riotId)] ?? null;
}

/** Recherche du classement : sous-chaîne du Riot ID, par rang croissant. */
export function searchFrozenPlayers(query: string, limit: number): FrozenPlayer[] {
  const q = query.trim().toLowerCase();
  return Object.entries(allPlayers())
    .filter(([key]) => key.includes(q))
    .map(([, p]) => p)
    .sort((a, b) => (a.rank?.position ?? Infinity) - (b.rank?.position ?? Infinity))
    .slice(0, limit);
}

/** Le patch et la date affichés par la mention « données figées ». */
export function frozenLabel(): { patch: string | null; date: string } {
  const meta = readJson<{ frozenAt: string }>("meta.json");
  const date = meta ? new Date(meta.frozenAt) : new Date();
  return {
    patch: FROZEN ? frozenPatches().defaultPatch : null,
    date: date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
  };
}
