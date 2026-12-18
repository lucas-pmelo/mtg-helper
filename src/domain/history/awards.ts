import type { CardRef, Deck, Id, Match, Person } from '../types';
import { computeDeckRanking, computePlayerRanking, groupMatchesByDay } from './rankings';

export type AwardHolder = {
  name: string;
  subtitle?: string;
  commander?: CardRef;
};

export type AwardTone = 'glory' | 'shame';

export type Award = {
  id: string;
  tone: AwardTone;
  title: string;
  criterion: string;
  holders: AwardHolder[];
  score: string;
};

type Scored<T> = { item: T; keys: number[] };

/** A streak of one is just a result, and one deck is no versatility: not worth a trophy. */
const MIN_STREAK = 2;
const MIN_DISTINCT_DECKS = 2;
/** One unlucky game should not brand a deck as the worst of the season. */
const MIN_DECK_GAMES = 2;

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const percent = (rate: number) => `${Math.round(rate * 100)}%`;

const winRateOf = (wins: number, played: number) => (played === 0 ? 0 : wins / played);

function compareKeys(a: number[], b: number[]): number {
  for (let index = 0; index < a.length; index++) {
    if (a[index] !== b[index]) return b[index] - a[index];
  }
  return 0;
}

/** Every candidate tied with the best one: a shared first place is a shared trophy. */
function leaders<T>(candidates: Scored<T>[]): T[] {
  const sorted = [...candidates].sort((a, b) => compareKeys(a.keys, b.keys));
  const best = sorted[0];
  if (!best) return [];

  return sorted.filter((candidate) => compareKeys(candidate.keys, best.keys) === 0).map(({ item }) => item);
}

/** Within a day the store keeps insertion order, which is the order the table played in. */
function chronological(matches: readonly Match[]): Match[] {
  return [...matches].sort((a, b) => a.playedOn.localeCompare(b.playedOn));
}

function longestStreak(matches: readonly Match[], personId: Id, winning: boolean): number {
  let longest = 0;
  let current = 0;

  for (const match of chronological(matches)) {
    if (!match.participants.some((participant) => participant.personId === personId)) continue;

    current = (match.winnerPersonId === personId) === winning ? current + 1 : 0;
    longest = Math.max(longest, current);
  }

  return longest;
}

function nightsWon(matches: readonly Match[], personId: Id): number {
  return groupMatchesByDay(matches).filter((day) => {
    const top = day.winners[0]?.wins ?? 0;
    return day.winners.some((winner) => winner.personId === personId && winner.wins === top);
  }).length;
}

function distinctDecksPiloted(matches: readonly Match[], personId: Id): number {
  const deckIds = matches.flatMap((match) =>
    match.participants
      .filter((participant) => participant.personId === personId)
      .map((participant) => participant.deckId),
  );

  return new Set(deckIds).size;
}

export function computeSeasonAwards(
  matches: readonly Match[],
  people: readonly Person[],
  decks: readonly Deck[],
): Award[] {
  if (matches.length === 0) return [];

  const nameOf = (personId: Id) =>
    people.find((person) => person.id === personId)?.name ?? 'Desconhecido';
  const asHolders = (personIds: Id[]) => personIds.map((personId) => ({ name: nameOf(personId) }));

  const players = computePlayerRanking(matches, people).filter((stat) => stat.played > 0);
  const deckStats = computeDeckRanking(matches, decks).filter((stat) => stat.played > 0);
  const awards: Award[] = [];

  const champions = leaders(
    players.filter((stat) => stat.wins > 0).map((stat) => ({ item: stat, keys: [stat.wins, stat.winRate] })),
  );
  if (champions.length > 0) {
    const [first] = champions;
    awards.push({
      id: 'champion',
      tone: 'glory',
      title: 'Campeão da temporada',
      criterion: 'Mais vitórias no total.',
      holders: asHolders(champions.map((stat) => stat.personId)),
      score: `${plural(first.wins, 'vitória', 'vitórias')} em ${plural(first.played, 'jogo', 'jogos')}`,
    });
  }

  const mostPlayed = Math.max(...players.map((stat) => stat.played));
  const minimumPlayed = Math.ceil(mostPlayed / 2);
  const bestPlayers = leaders(
    players
      .filter((stat) => stat.wins > 0 && stat.played >= minimumPlayed)
      .map((stat) => ({ item: stat, keys: [stat.winRate, stat.wins] })),
  );
  if (bestPlayers.length > 0) {
    const [first] = bestPlayers;
    awards.push({
      id: 'best-player',
      tone: 'glory',
      title: 'Melhor jogador',
      criterion: `Melhor aproveitamento entre quem jogou ao menos ${plural(minimumPlayed, 'partida', 'partidas')}.`,
      holders: asHolders(bestPlayers.map((stat) => stat.personId)),
      score: `${percent(first.winRate)} · ${first.wins} de ${first.played}`,
    });
  }

  const builders = [...new Set(deckStats.map((stat) => stat.personId))].map((personId) => {
    const owned = deckStats.filter((stat) => stat.personId === personId);
    const wins = owned.reduce((sum, stat) => sum + stat.wins, 0);
    const played = owned.reduce((sum, stat) => sum + stat.played, 0);
    return {
      personId,
      wins,
      played,
      decks: owned.filter((stat) => stat.wins > 0).length,
      winRate: winRateOf(wins, played),
    };
  });
  const bestBuilders = leaders(
    builders.filter((builder) => builder.wins > 0).map((builder) => ({ item: builder, keys: [builder.wins, builder.winRate] })),
  );
  if (bestBuilders.length > 0) {
    const [first] = bestBuilders;
    awards.push({
      id: 'deck-builder',
      tone: 'glory',
      title: 'Melhor deck builder',
      criterion: 'Mais vitórias dos decks que montou, não importa quem pilotou.',
      holders: asHolders(bestBuilders.map((builder) => builder.personId)),
      score: `${plural(first.wins, 'vitória', 'vitórias')} com ${plural(first.decks, 'deck', 'decks')} · ${percent(first.winRate)}`,
    });
  }

  const topDecks = leaders(
    deckStats.filter((stat) => stat.wins > 0).map((stat) => ({ item: stat, keys: [stat.wins, stat.winRate] })),
  );
  if (topDecks.length > 0) {
    const [first] = topDecks;
    awards.push({
      id: 'deck',
      tone: 'glory',
      title: 'Deck da temporada',
      criterion: 'O comandante que mais venceu.',
      holders: topDecks.map((stat) => ({
        name: stat.commander.name,
        subtitle: `de ${nameOf(stat.personId)}`,
        commander: stat.commander,
      })),
      score: `${plural(first.wins, 'vitória', 'vitórias')} em ${plural(first.played, 'jogo', 'jogos')}`,
    });
  }

  const nightKings = leaders(
    players
      .map((stat) => ({ item: stat.personId, keys: [nightsWon(matches, stat.personId)] }))
      .filter((candidate) => candidate.keys[0] > 0),
  );
  const nights = nightKings.length > 0 ? nightsWon(matches, nightKings[0]) : 0;
  if (nights > 0) {
    awards.push({
      id: 'night-king',
      tone: 'glory',
      title: 'Rei da noite',
      criterion: 'Mais noites terminadas no topo das vitórias.',
      holders: asHolders(nightKings),
      score: plural(nights, 'noite', 'noites'),
    });
  }

  const streakers = leaders(
    players
      .map((stat) => ({ item: stat.personId, keys: [longestStreak(matches, stat.personId, true)] }))
      .filter((candidate) => candidate.keys[0] >= MIN_STREAK),
  );
  if (streakers.length > 0) {
    awards.push({
      id: 'streak',
      tone: 'glory',
      title: 'Imparável',
      criterion: 'Maior sequência de vitórias seguidas.',
      holders: asHolders(streakers),
      score: `${longestStreak(matches, streakers[0], true)} seguidas`,
    });
  }

  const regulars = leaders(players.map((stat) => ({ item: stat, keys: [stat.played] })));
  awards.push({
    id: 'regular',
    tone: 'glory',
    title: 'Figurinha carimbada',
    criterion: 'Quem mais sentou à mesa.',
    holders: asHolders(regulars.map((stat) => stat.personId)),
    score: plural(regulars[0].played, 'partida', 'partidas'),
  });

  const versatile = leaders(
    players
      .map((stat) => ({ item: stat.personId, keys: [distinctDecksPiloted(matches, stat.personId)] }))
      .filter((candidate) => candidate.keys[0] >= MIN_DISTINCT_DECKS),
  );
  if (versatile.length > 0) {
    awards.push({
      id: 'versatile',
      tone: 'glory',
      title: 'Mais versátil',
      criterion: 'Pilotou mais comandantes diferentes.',
      holders: asHolders(versatile),
      score: plural(distinctDecksPiloted(matches, versatile[0]), 'deck', 'decks'),
    });
  }

  awards.push(...shameAwards(matches, players, deckStats, builders, nameOf));

  return awards;
}

type PlayerStat = ReturnType<typeof computePlayerRanking>[number];
type DeckStat = ReturnType<typeof computeDeckRanking>[number];
type BuilderStat = { personId: Id; wins: number; played: number; winRate: number };

function shameAwards(
  matches: readonly Match[],
  players: PlayerStat[],
  deckStats: DeckStat[],
  builders: BuilderStat[],
  nameOf: (personId: Id) => string,
): Award[] {
  const asHolders = (personIds: Id[]) => personIds.map((personId) => ({ name: nameOf(personId) }));
  const awards: Award[] = [];

  const punchingBags = leaders(
    players
      .filter((stat) => stat.played > stat.wins)
      .map((stat) => ({ item: stat, keys: [stat.played - stat.wins, -stat.winRate] })),
  );
  if (punchingBags.length > 0) {
    const [first] = punchingBags;
    awards.push({
      id: 'most-losses',
      tone: 'shame',
      title: 'Saco de pancadas',
      criterion: 'Quem mais perdeu.',
      holders: asHolders(punchingBags.map((stat) => stat.personId)),
      score: `${plural(first.played - first.wins, 'derrota', 'derrotas')} em ${plural(first.played, 'jogo', 'jogos')}`,
    });
  }

  const mostBuilderGames = Math.max(0, ...builders.map((builder) => builder.played));
  const minimumBuilderGames = Math.ceil(mostBuilderGames / 2);
  const eligibleBuilders = builders.filter((builder) => builder.played >= minimumBuilderGames);
  const worstBuilders = leaders(
    eligibleBuilders.map((builder) => ({
      item: builder,
      keys: [-builder.winRate, builder.played - builder.wins],
    })),
  );
  if (worstBuilders.length < eligibleBuilders.length) {
    const [first] = worstBuilders;
    awards.push({
      id: 'worst-builder',
      tone: 'shame',
      title: 'Pior deck builder',
      criterion: `Pior aproveitamento dos decks que montou, entre quem teve ao menos ${plural(minimumBuilderGames, 'jogo', 'jogos')} com seus decks.`,
      holders: asHolders(worstBuilders.map((builder) => builder.personId)),
      score: `${plural(first.wins, 'vitória', 'vitórias')} em ${plural(first.played, 'jogo', 'jogos')} · ${percent(first.winRate)}`,
    });
  }

  const eligibleDecks = deckStats.filter((stat) => stat.played >= MIN_DECK_GAMES);
  const worstDecks = leaders(
    eligibleDecks.map((stat) => ({ item: stat, keys: [-stat.winRate, stat.played] })),
  );
  if (worstDecks.length < eligibleDecks.length) {
    const [first] = worstDecks;
    awards.push({
      id: 'worst-deck',
      tone: 'shame',
      title: 'Deck de enfeite',
      criterion: `Pior aproveitamento entre os decks com ${MIN_DECK_GAMES} jogos ou mais.`,
      holders: worstDecks.map((stat) => ({
        name: stat.commander.name,
        subtitle: `de ${nameOf(stat.personId)}`,
        commander: stat.commander,
      })),
      score: `${plural(first.wins, 'vitória', 'vitórias')} em ${plural(first.played, 'jogo', 'jogos')}`,
    });
  }

  const jinxed = leaders(
    players
      .map((stat) => ({ item: stat.personId, keys: [longestStreak(matches, stat.personId, false)] }))
      .filter((candidate) => candidate.keys[0] >= MIN_STREAK),
  );
  if (jinxed.length > 0) {
    awards.push({
      id: 'losing-streak',
      tone: 'shame',
      title: 'Pé-frio',
      criterion: 'Maior sequência de derrotas seguidas.',
      holders: asHolders(jinxed),
      score: `${longestStreak(matches, jinxed[0], false)} derrotas seguidas`,
    });
  }

  const fewestPlayed = Math.min(...players.map((stat) => stat.played));
  const missing = players.filter((stat) => stat.played === fewestPlayed);
  if (missing.length < players.length) {
    awards.push({
      id: 'least-played',
      tone: 'shame',
      title: 'Sumido',
      criterion: 'Quem menos apareceu na mesa.',
      holders: asHolders(missing.map((stat) => stat.personId)),
      score: plural(fewestPlayed, 'partida', 'partidas'),
    });
  }

  return awards;
}
