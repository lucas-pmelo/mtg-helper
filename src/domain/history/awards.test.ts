import { describe, expect, test } from 'vitest';
import { computeSeasonAwards, type Award } from './awards';
import { makeCardRef, makeDeck } from '../../tests/factories/make-deck';
import { makeMatch } from '../../tests/factories/make-match';
import { makePerson } from '../../tests/factories/make-person';

const people = [
  makePerson({ id: 'ana', name: 'Ana' }),
  makePerson({ id: 'bob', name: 'Bob' }),
  makePerson({ id: 'carol', name: 'Carol' }),
  makePerson({ id: 'dan', name: 'Dan' }),
];

const atraxa = makeCardRef({ scryfallId: 'atraxa', name: 'Atraxa' });
const decks = [
  makeDeck({ id: 'ana-1', personId: 'ana', commander: atraxa }),
  makeDeck({ id: 'ana-2', personId: 'ana', commander: makeCardRef({ name: 'Edgar' }) }),
  makeDeck({ id: 'bob-1', personId: 'bob', commander: makeCardRef({ name: 'Krenko' }) }),
  makeDeck({ id: 'carol-1', personId: 'carol', commander: makeCardRef({ name: 'Yuriko' }) }),
];

const seat = (personId: string, deckId: string) => ({ personId, deckId });

/**
 * Bob wins the most (3 of 6), Ana has the best rate (2 of 3), and Ana's decks win
 * 4 times — once in her hands, twice in Bob's.
 */
const matches = [
  makeMatch({
    id: 'm1',
    playedOn: '2026-09-01',
    participants: [seat('ana', 'ana-1'), seat('bob', 'bob-1'), seat('carol', 'carol-1')],
    winnerPersonId: 'ana',
  }),
  makeMatch({
    id: 'm2',
    playedOn: '2026-09-01',
    participants: [seat('ana', 'ana-1'), seat('bob', 'bob-1'), seat('carol', 'carol-1')],
    winnerPersonId: 'ana',
  }),
  makeMatch({
    id: 'm3',
    playedOn: '2026-09-01',
    participants: [seat('ana', 'ana-2'), seat('bob', 'bob-1')],
    winnerPersonId: 'bob',
  }),
  makeMatch({
    id: 'm4',
    playedOn: '2026-09-08',
    participants: [seat('bob', 'bob-1'), seat('carol', 'carol-1')],
    winnerPersonId: 'carol',
  }),
  makeMatch({
    id: 'm5',
    playedOn: '2026-09-08',
    participants: [seat('bob', 'ana-2'), seat('carol', 'carol-1')],
    winnerPersonId: 'bob',
  }),
  makeMatch({
    id: 'm6',
    playedOn: '2026-09-08',
    participants: [seat('bob', 'ana-1'), seat('carol', 'carol-1')],
    winnerPersonId: 'bob',
  }),
];

const awardOf = (awards: Award[], id: string) => awards.find((award) => award.id === id);
const holdersOf = (awards: Award[], id: string) =>
  awardOf(awards, id)?.holders.map((holder) => holder.name);

describe('computeSeasonAwards', () => {
  const awards = computeSeasonAwards(matches, people, decks);

  test('should give no awards to a season without matches', () => {
    expect(computeSeasonAwards([], people, decks)).toEqual([]);
  });

  test('should crown the player with the most wins as champion', () => {
    expect(awardOf(awards, 'champion')).toMatchObject({
      holders: [{ name: 'Bob' }],
      score: '3 vitórias em 6 jogos',
    });
  });

  test('should give best player to the best win rate among regular players', () => {
    expect(awardOf(awards, 'best-player')).toMatchObject({
      holders: [{ name: 'Ana' }],
      criterion: 'Melhor aproveitamento entre quem jogou ao menos 3 partidas.',
      score: '67% · 2 de 3',
    });
  });

  test('should leave out of best player someone who barely played', () => {
    const lucky = makeMatch({
      id: 'lucky',
      playedOn: '2026-09-08',
      participants: [seat('dan', 'bob-1'), seat('carol', 'carol-1')],
      winnerPersonId: 'dan',
    });

    expect(holdersOf(computeSeasonAwards([...matches, lucky], people, decks), 'best-player')).toEqual([
      'Ana',
    ]);
  });

  test('should credit the deck builder with wins of their decks in anyone hands', () => {
    expect(awardOf(awards, 'deck-builder')).toMatchObject({
      holders: [{ name: 'Ana' }],
      score: '4 vitórias com 2 decks · 80%',
    });
  });

  test('should pick the deck with the most wins, showing its owner', () => {
    expect(awardOf(awards, 'deck')).toMatchObject({
      holders: [{ name: 'Atraxa', subtitle: 'de Ana', commander: atraxa }],
      score: '3 vitórias em 3 jogos',
    });
  });

  test('should share night king between players who each topped one night', () => {
    expect(awardOf(awards, 'night-king')).toMatchObject({
      holders: [{ name: 'Bob' }, { name: 'Ana' }],
      score: '1 noite',
    });
  });

  test('should follow the order matches were played for the longest streak', () => {
    expect(awardOf(awards, 'streak')).toMatchObject({
      holders: [{ name: 'Bob' }, { name: 'Ana' }],
      score: '2 seguidas',
    });
  });

  test('should skip the streak award when nobody won twice in a row', () => {
    const alternating = [
      makeMatch({ id: 'a', playedOn: '2026-09-01', winnerPersonId: 'ana' }),
      makeMatch({ id: 'b', playedOn: '2026-09-02', winnerPersonId: 'bob' }),
    ];

    expect(awardOf(computeSeasonAwards(alternating, people, decks), 'streak')).toBeUndefined();
  });

  test('should name whoever sat at the most tables', () => {
    expect(awardOf(awards, 'regular')).toMatchObject({
      holders: [{ name: 'Bob' }],
      score: '6 partidas',
    });
  });

  test('should name whoever piloted the most different decks', () => {
    expect(awardOf(awards, 'versatile')).toMatchObject({
      holders: [{ name: 'Bob' }],
      score: '3 decks',
    });
  });

  test('should name whoever lost the most as the punching bag', () => {
    expect(awardOf(awards, 'most-losses')).toMatchObject({
      tone: 'shame',
      holders: [{ name: 'Carol' }],
      score: '4 derrotas em 5 jogos',
    });
  });

  test('should name the worst deck builder by the win rate of their decks', () => {
    expect(awardOf(awards, 'worst-builder')).toMatchObject({
      tone: 'shame',
      holders: [{ name: 'Carol' }],
      score: '1 vitória em 5 jogos · 20%',
    });
  });

  test('should name the deck with the worst win rate as decoration', () => {
    expect(awardOf(awards, 'worst-deck')).toMatchObject({
      tone: 'shame',
      holders: [{ name: 'Yuriko', subtitle: 'de Carol' }],
      score: '1 vitória em 5 jogos',
    });
  });

  test('should name the longest losing streak as the jinx', () => {
    expect(awardOf(awards, 'losing-streak')).toMatchObject({
      tone: 'shame',
      holders: [{ name: 'Bob' }, { name: 'Carol' }],
      score: '2 derrotas seguidas',
    });
  });

  test('should name whoever played the least as missing, ignoring who never showed up', () => {
    expect(awardOf(awards, 'least-played')).toMatchObject({
      tone: 'shame',
      holders: [{ name: 'Ana' }],
      score: '3 partidas',
    });
  });

  test('should skip the shame awards that would blame everyone at once', () => {
    const even = computeSeasonAwards(
      [makeMatch({ id: 'a' }), makeMatch({ id: 'b', winnerPersonId: 'bob' })],
      people,
      [makeDeck({ id: 'ana-1', personId: 'ana' }), makeDeck({ id: 'bob-1', personId: 'bob' })],
    );

    expect(awardOf(even, 'worst-builder')).toBeUndefined();
    expect(awardOf(even, 'worst-deck')).toBeUndefined();
    expect(awardOf(even, 'least-played')).toBeUndefined();
  });

  test('should keep a deck with a single game out of the worst deck', () => {
    const oneGame = makeMatch({
      id: 'one',
      playedOn: '2026-09-08',
      participants: [seat('dan', 'dan-1'), seat('ana', 'ana-1')],
      winnerPersonId: 'ana',
    });
    const withDan = [...decks, makeDeck({ id: 'dan-1', personId: 'dan', commander: makeCardRef({ name: 'Zada' }) })];

    expect(holdersOf(computeSeasonAwards([...matches, oneGame], people, withDan), 'worst-deck')).toEqual([
      'Yuriko',
    ]);
  });

  test('should share the champion title on a full tie', () => {
    const tied = [
      makeMatch({ id: 'a', winnerPersonId: 'ana' }),
      makeMatch({ id: 'b', winnerPersonId: 'bob' }),
    ];

    expect(holdersOf(computeSeasonAwards(tied, people, decks), 'champion')).toEqual(['Ana', 'Bob']);
  });

  test('should name an unknown player instead of failing', () => {
    const ghost = [
      makeMatch({ participants: [seat('ghost', 'bob-1'), seat('ana', 'ana-1')], winnerPersonId: 'ghost' }),
    ];

    expect(holdersOf(computeSeasonAwards(ghost, people, decks), 'deck-builder')).toEqual(['Bob']);
  });
});
