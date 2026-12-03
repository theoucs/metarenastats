/**
 * Noms de fichiers de data/frozen/, partagés par l'export (scripts/freeze.ts)
 * et la lecture (lib/frozen.ts). Sans dépendance, pour que le script ne tire
 * pas le code de lecture et inversement.
 */

/** `champion:ahri@16.23` → `champion__ahri@16.23.json` : `:` est interdit dans
 *  un nom de fichier sous Windows et gênant partout ailleurs. */
export function frozenFileName(snapshotKey: string): string {
  return `${snapshotKey.replace(/:/g, "__")}.json`;
}

/** Les Riot ID ne sont pas sensibles à la casse : `Necrosis#BCL2` et
 *  `necrosis#bcl2` désignent le même joueur. */
export function frozenPlayerKey(riotId: string): string {
  return riotId.trim().toLowerCase();
}
