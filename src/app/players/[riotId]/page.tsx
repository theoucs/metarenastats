import { headers } from "next/headers";
import {
  searchPlayerMatches,
  findKnownPlayerByRiotId,
  fetchSummonerProfile,
  normalizeRiotId,
  clientIpFrom,
} from "@/lib/riotSearch";
import { getPlayerProfile } from "@/lib/aggregate";
import { resolveChampion, profileIconUrl } from "@/lib/gameData";
import { getPlayerRank } from "@/lib/playerRatings";
import { RATING_MIN_GAMES } from "@/lib/rating";
import { RankBadge } from "@/components/RankBadge";
import { StatPill, top1Color, top3Color, avgPlacementColor, formatCount } from "@/lib/statsDisplay";
import { StatsTable, type StatsRow } from "@/components/StatsTable";
import { MatchCard } from "@/components/MatchCard";
import { FROZEN, frozenPlayer, frozenLabel } from "@/lib/frozen";

export const dynamic = "force-dynamic";

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ riotId: string }>;
}) {
  const { riotId: rawParam } = await params;
  // Le tag par défaut est appliqué ici aussi, pas seulement dans la barre de
  // recherche : /players/Theoucs doit marcher, qu'on y arrive par un lien
  // partagé, l'historique du navigateur ou une URL tapée à la main.
  const riotId = normalizeRiotId(decodeURIComponent(rawParam)) ?? decodeURIComponent(rawParam);

  // Site figé : ni Riot ni la base. Seuls les joueurs du classement publié
  // ont été exportés (scripts/freeze.ts), avec ce que leur page montrait déjà.
  const frozen = FROZEN ? frozenPlayer(riotId) : null;
  const result: Awaited<ReturnType<typeof searchPlayerMatches>> = FROZEN
    ? { ok: false, status: 410, error: "" }
    : await searchPlayerMatches(riotId, clientIpFrom(await headers()));

  let puuid: string | null = null;
  let displayRiotId = riotId;
  let liveError: string | null = null;

  if (FROZEN) {
    puuid = frozen?.puuid ?? null;
    displayRiotId = frozen?.riotId ?? riotId;
  } else if (result.ok) {
    puuid = result.account.puuid;
    displayRiotId = `${result.account.gameName}#${result.account.tagLine}`;
  } else {
    liveError = result.error;
    // Riot lookup failed (most likely our dev key expired) — if this player
    // was searched before, fall back to what we already have instead of a
    // hard error, so the site stays useful even mid key-outage.
    const known = await findKnownPlayerByRiotId(riotId);
    if (known) {
      puuid = known.puuid;
      displayRiotId = known.riotId;
    }
  }

  if (!puuid) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 text-center sm:px-6 sm:py-12">
        <h1 className="font-display text-h1 font-semibold tracking-tight text-primary">{riotId}</h1>
        <div className="mt-8 rounded-lg border border-subtle bg-raised/40 p-10 text-secondary">
          {FROZEN
            ? `This player isn't in the archive. MetArenaStats stopped collecting matches on ${frozenLabel().date}, and only the top ${"1,000"} of its leaderboard were kept.`
            : (liveError ?? "Player not found.")}
        </div>
      </div>
    );
  }

  // L'icône d'invocateur identifie le joueur bien mieux que son champion le plus
  // joué : c'est l'avatar qu'il a lui-même choisi, et il reste stable quand ses
  // stats bougent. L'appel vit sur le host `euw1`, dont le compteur de débit est
  // distinct de celui d'`europe` — il ne ralentit donc pas la recherche.
  const [profile, summoner, rank] = frozen
    ? [frozen.profile, null, frozen.rank]
    : await Promise.all([getPlayerProfile(puuid), fetchSummonerProfile(puuid), getPlayerRank(puuid)]);
  const topChampion = profile.champions[0];
  const topChampionInfo = topChampion ? resolveChampion(topChampion.champion) : undefined;

  const championRows: StatsRow[] = profile.champions.map((c) => {
    const info = resolveChampion(c.champion);
    return {
      key: info?.id ?? c.champion,
      name: info?.name ?? c.champion,
      iconUrl: info?.iconUrl,
      games: c.games,
      top3Rate: c.top3Rate,
      top1Rate: c.top1Rate,
      avgPlacement: c.avgPlacement,
      playRate: c.playRate,
    };
  });

  const [gameName, tagLine] = displayRiotId.split("#");

  return (
    <div>
      <div className="relative h-[220px] w-full overflow-hidden bg-raised">
        {topChampionInfo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${topChampionInfo.id}_0.jpg`}
            alt=""
            loading="lazy"
            width={308}
            height={560}
            className="absolute inset-0 h-full w-full object-cover object-top opacity-[0.15]"
          />
        )}
        {/* from-35% guarantees the bottom ~77px is fully opaque — same fix as
            the champion page banner, see comment there. */}
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-base)] from-35% via-[var(--bg-base)]/85 via-65% to-[var(--bg-base)]/45" />
        <div className="relative mx-auto flex h-full max-w-6xl items-end px-4 pb-10 sm:px-6">
          <div className="flex items-center gap-4">
            {/* Icône d'invocateur en priorité ; repli sur le champion le plus
                joué quand Riot est injoignable (clé expirée) et qu'on affiche
                des données déjà en base. */}
            {summoner ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profileIconUrl(summoner.profileIconId)}
                alt=""
                className="h-16 w-16 rounded-xl border border-subtle object-cover shadow-[var(--elev-2)]"
              />
            ) : topChampionInfo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={topChampionInfo.iconUrl}
                alt=""
                className="h-16 w-16 rounded-xl border border-subtle object-cover shadow-[var(--elev-2)]"
              />
            ) : (
              <div className="h-16 w-16 rounded-xl border border-subtle bg-raised" />
            )}
            <div>
              <h1 className="font-display text-h1 font-semibold tracking-tight text-primary">
                {gameName}
                <span className="text-secondary">#{tagLine}</span>
              </h1>
              <p className="text-small text-secondary">
                {summoner ? `Level ${summoner.summonerLevel}` : "Arena player"}
                {topChampionInfo ? ` · mains ${topChampionInfo.name}` : ""}
              </p>
              {/* Le rang, ou la raison précise de son absence : « Unranked »
                  seul laisserait croire à un niveau, alors que c'est un
                  manque de parties suivies. */}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-small">
                {rank ? (
                  <>
                    <RankBadge tier={rank.tier} size="lg" />
                    <span className="text-muted">
                      #{formatCount(rank.position)} of {formatCount(rank.outOf)} ranked
                    </span>
                  </>
                ) : profile.games >= RATING_MIN_GAMES ? (
                  // Assez de parties, mais le classement n'est recalculé qu'une
                  // fois par heure : un joueur tout juste cherché n'y est pas
                  // encore. Sans ce cas, la soustraction ci-dessous devenait
                  // négative (« -7 more tracked games »).
                  <span className="text-muted">Unranked. The rank arrives with the next hourly update.</span>
                ) : profile.games > 0 ? (
                  <span className="text-muted">
                    Unranked: {RATING_MIN_GAMES - profile.games} more tracked game
                    {RATING_MIN_GAMES - profile.games === 1 ? "" : "s"} to get a rank
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6 sm:pb-12">
        {/* relative + z-10: see identical comment in champions/[slug]/page.tsx
            — the banner is `position: relative`, which paints above
            non-positioned siblings regardless of DOM order. */}
        <div className="relative z-10 -mt-8">
          {FROZEN && (
            <p className="mt-4 rounded-lg border border-subtle bg-raised/40 px-4 py-2.5 text-small text-secondary">
              Archived profile: match collection stopped on {frozenLabel().date}, so these numbers no longer change.
            </p>
          )}
          {!FROZEN && liveError && (
            <p className="mt-4 rounded-lg border border-[color:var(--warning-border)] bg-[color:var(--warning-muted)] px-4 py-2.5 text-small text-warning">
              Couldn&apos;t refresh from Riot right now: {liveError} Showing previously saved data.
            </p>
          )}

          {profile.games === 0 ? (
            <div className="mt-8 rounded-lg border border-subtle bg-raised/40 p-10 text-center text-secondary">
              No Arena games found for this player yet.
            </div>
          ) : (
            <>
              <div className="mt-6 grid grid-cols-2 gap-3 [&>*:first-child]:col-span-2 sm:grid-cols-4 sm:[&>*:first-child]:col-span-1">
                <StatPill
                  label="Avg Placement"
                  value={profile.avgPlacement.toFixed(2)}
                  colorClass={avgPlacementColor(profile.avgPlacement)}
                  emphasis
                />
                <StatPill
                  label="% Top 1"
                  value={`${(profile.top1Rate * 100).toFixed(1)}%`}
                  colorClass={top1Color(profile.top1Rate)}
                />
                <StatPill
                  label="% Top 3"
                  value={`${(profile.top3Rate * 100).toFixed(1)}%`}
                  colorClass={top3Color(profile.top3Rate)}
                />
                <StatPill label="Games" value={String(profile.games)} />
              </div>

              <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_minmax(0,380px)]">
                <div className="min-w-0">
                  <h2 className="font-display text-h2 font-semibold text-primary">Match History</h2>
                  {result.ok && result.missing > 0 && (
                    <p className="mt-2 text-small text-muted">
                      {result.missing} recent {result.missing === 1 ? "game" : "games"} couldn&apos;t be loaded
                      from Riot. They&apos;ll be added within the hour.
                    </p>
                  )}
                  {result.ok && result.matches.length > 0 ? (
                    <div className="mt-4 flex flex-col gap-3">
                      {result.matches.map((match) => (
                        <MatchCard key={match.matchId} match={match} />
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 rounded-lg border border-subtle bg-raised/20 p-3 text-small text-muted">
                      {FROZEN
                        ? "Match history isn't part of the archive: only the season totals were kept."
                        : result.ok
                          ? "No recent Arena games found."
                          : "Live match history is unavailable right now."}
                    </p>
                  )}
                </div>

                <div className="min-w-0">
                  <h2 className="font-display text-h2 font-semibold text-primary">Top Champions</h2>
                  <p className="mt-1 text-small text-secondary">Across this player&apos;s own games.</p>
                  <div className="mt-4">
                    <StatsTable rows={championRows} linkPrefix="/champions/" compact />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
