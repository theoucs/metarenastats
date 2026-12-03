/**
 * Fige le site : exporte tout ce que les pages lisent en base vers data/frozen/.
 *
 *   npx tsx --env-file=.env.local scripts/freeze.ts
 *
 * ─── POURQUOI ────────────────────────────────────────────────────────────────
 *
 * Depuis l'expiration de la clé Riot, plus aucun match n'arrive : la base ne
 * change plus, et le site recalculait chaque heure les mêmes chiffres sur une
 * base Supabase Pro (~1,5 Go) et un compte Vercel Pro. Le site reste en ligne
 * comme vitrine, mais ce qu'il affiche tient dans quelques mégaoctets de JSON :
 *
 *  - les 364 snapshots (tier lists, pages de champion, classement, compteurs) ;
 *  - la liste des patchs publiés ;
 *  - les 1 000 joueurs du classement publié, avec ce que leur page affichait
 *    déjà depuis l'expiration de la clé (profil, rang, champions).
 *
 * Avec MAR_FROZEN=1, les pages lisent ces fichiers et ne touchent plus la base
 * (voir src/lib/frozen.ts). Relancer le crawl un jour : retirer MAR_FROZEN,
 * remettre les variables Supabase et réactiver les deux workflows.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { supabaseAdmin } from "@/lib/supabase";
import { getPatchContext } from "@/lib/patches";
import { getPlayerProfile } from "@/lib/aggregate";
import { getPlayerRank } from "@/lib/playerRatings";
import { frozenFileName, frozenPlayerKey } from "@/lib/frozenKeys";

const OUT = path.join(process.cwd(), "data", "frozen");

async function main() {
  const db = supabaseAdmin;
  if (!db) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquantes");

  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(OUT, "snapshots"), { recursive: true });

  // 1. Snapshots, un fichier par clé : une page ne charge que le sien.
  const { data: snaps, error } = await db.from("stats_snapshots").select("key, payload, computed_at");
  if (error) throw error;
  let latest = "";
  for (const s of snaps ?? []) {
    await writeFile(path.join(OUT, "snapshots", frozenFileName(s.key)), JSON.stringify(s.payload));
    if (s.computed_at > latest) latest = s.computed_at;
  }
  console.log(`snapshots : ${snaps?.length}`);

  // 2. Patchs, tels que getPatchContext les rend aux pages.
  const patches = await getPatchContext();
  await writeFile(path.join(OUT, "patches.json"), JSON.stringify(patches));
  console.log(`patchs : ${patches.options.map((o) => o.patch).join(", ")} (défaut ${patches.defaultPatch})`);

  // 3. Les joueurs du classement publié : ceux vers lesquels le site fait des liens.
  const leaderboard = (snaps ?? []).find((s) => s.key === "leaderboard")?.payload as
    | { players: { puuid: string; riotId: string }[] }
    | undefined;
  if (!leaderboard) throw new Error("snapshot leaderboard absent");
  const players: Record<string, unknown> = {};
  let done = 0;
  const queue = [...leaderboard.players];
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const [profile, rank] = await Promise.all([getPlayerProfile(p.puuid), getPlayerRank(p.puuid)]);
        players[frozenPlayerKey(p.riotId)] = { riotId: p.riotId, puuid: p.puuid, profile, rank };
        if (++done % 100 === 0) console.log(`joueurs : ${done}/${leaderboard.players.length}`);
      }
    }),
  );
  await writeFile(path.join(OUT, "players.json"), JSON.stringify(players));
  console.log(`joueurs : ${Object.keys(players).length}`);

  await writeFile(
    path.join(OUT, "meta.json"),
    JSON.stringify({ frozenAt: new Date().toISOString(), lastComputedAt: latest }, null, 2),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
