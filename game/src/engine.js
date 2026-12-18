// Lantern Tide rules engine: pure card logic with no drawing and no DOM,
// so the same functions drive the live game, the rival's brain, the
// screenshot staging and the automated full-match test.
//
// The deck (28 cards):
//   four harbor suits, ranks 1-6 ....... Lantern, Tide, Gull, Rope
//   Storm  x2  wild trump, worth 10 .... beats every suit card
//   Anchor x1  worth 8 ................. the only card that beats Storm
//   Beacon x1  worth 6 ................. counts as rank 7 of the led suit
//                                        (or of trump when led) and
//                                        reveals the rival's hand
//
// A round: 6 cards each, a trump suit is flipped from the deck (that card
// goes to the bottom, so it is still drawn later), then trick by trick
// the winner leads and both players draw back up. 14 tricks a round.
// Trick winner scores the printed worth of both cards, +2 when the
// winning card is trump suit, +5 for every third trick won in a row.
// First to 110 at the end of a round takes the match; otherwise another
// round is dealt with scores carried over.

import { shuffle } from './random.js';

export const SUITS = [
  { id: 'lantern', name: 'Lantern', color: '#ffb84d', deep: '#8a4d12', glyph: 'lantern' },
  { id: 'tide', name: 'Tide', color: '#2fd4c4', deep: '#0c5f5a', glyph: 'wave' },
  { id: 'gull', name: 'Gull', color: '#e8f2ff', deep: '#3d5a80', glyph: 'gull' },
  { id: 'rope', name: 'Rope', color: '#ff7a6b', deep: '#7c2d24', glyph: 'knot' },
];

export const SPECIALS = {
  storm: { id: 'storm', name: 'Storm', worth: 10, color: '#b79cff', deep: '#3b2a6e' },
  anchor: { id: 'anchor', name: 'Anchor', worth: 8, color: '#ffd166', deep: '#6e5410' },
  beacon: { id: 'beacon', name: 'Beacon', worth: 6, color: '#8be9a8', deep: '#1d5c34' },
};

export const HAND_SIZE = 6;
export const MATCH_TARGET = 110;
export const TRUMP_BONUS = 2;
export const STREAK_BONUS = 5;

let nextCardId = 1;

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 6; rank++) {
      deck.push({ uid: nextCardId++, kind: 'suit', suit: suit.id, rank, worth: rank });
    }
  }
  deck.push({ uid: nextCardId++, kind: 'storm', suit: null, rank: 0, worth: SPECIALS.storm.worth });
  deck.push({ uid: nextCardId++, kind: 'storm', suit: null, rank: 0, worth: SPECIALS.storm.worth });
  deck.push({ uid: nextCardId++, kind: 'anchor', suit: null, rank: 0, worth: SPECIALS.anchor.worth });
  deck.push({ uid: nextCardId++, kind: 'beacon', suit: null, rank: 0, worth: SPECIALS.beacon.worth });
  return deck;
}

export function suitOf(id) {
  return SUITS.find((s) => s.id === id) || null;
}

export function cardLabel(card) {
  if (card.kind !== 'suit') return SPECIALS[card.kind].name;
  return `${suitOf(card.suit).name} ${card.rank}`;
}

export function dealRound(rng) {
  // Shuffle, flip the trump indicator, tuck it under the deck, then deal
  // alternately so neither hand is a contiguous slice of the shuffle.
  const deck = shuffle(rng, buildDeck());
  let trumpCard = deck[0];
  let guard = 0;
  while (trumpCard.kind !== 'suit' && guard++ < deck.length) {
    deck.push(deck.shift());
    trumpCard = deck[0];
  }
  const trump = trumpCard.suit;
  deck.push(deck.shift()); // trump card to the bottom: drawn last
  const hands = [[], []];
  for (let i = 0; i < HAND_SIZE; i++) {
    hands[0].push(deck.pop());
    hands[1].push(deck.pop());
  }
  sortHand(hands[0], trump);
  sortHand(hands[1], trump);
  return { deck, hands, trump, trumpCard };
}

export function sortHand(hand, trump) {
  // Group by suit in harbor order, trump last (it is the treasure),
  // specials at the far right where the eye expects the big cards.
  const order = (card) => {
    if (card.kind !== 'suit') return 10 + ['beacon', 'anchor', 'storm'].indexOf(card.kind);
    const base = SUITS.findIndex((s) => s.id === card.suit);
    return card.suit === trump ? 5 : base;
  };
  hand.sort((a, b) => order(a) - order(b) || a.rank - b.rank || a.uid - b.uid);
  return hand;
}

export function strength(card, ledSuit, trump) {
  // One comparable number per card in a trick. Tiers, weakest first:
  // off-suit discard < led suit < trump suit < Storm < Anchor.
  // Beacon borrows the led suit at rank 7; led itself, it borrows trump.
  if (card.kind === 'anchor') return 500;
  if (card.kind === 'storm') return 400;
  if (card.kind === 'beacon') {
    // Led, it calls trump; answering a trump lead it is trump-tier too.
    // Answering any other suit it is simply that suit's rank 7.
    return ledSuit === null || ledSuit === trump ? 100 + 7 : 7;
  }
  if (card.suit === trump) return 100 + card.rank;
  if (ledSuit !== null && card.suit === ledSuit) return card.rank;
  if (ledSuit === null) return card.rank; // leading a plain suit
  return -10 + card.rank; // off-suit: can never take the trick
}

export function ledSuitOf(card, trump) {
  // What suit the follower must answer. Specials ask for nothing, except
  // Beacon, which calls trump when it leads.
  if (card.kind === 'suit') return card.suit;
  if (card.kind === 'beacon') return trump;
  return null;
}

export function legalCards(hand, ledCard, trump) {
  // Follow the led suit if you hold it; specials are always legal (they
  // are the harbor's wild weather). Leading: everything is legal.
  if (!ledCard) return hand.slice();
  const led = ledSuitOf(ledCard, trump);
  if (led === null) return hand.slice();
  const suited = hand.filter((c) => c.kind === 'suit' && c.suit === led);
  if (suited.length === 0) return hand.slice();
  return hand.filter((c) => c.kind !== 'suit' || c.suit === led);
}

export function trickWinner(leadCard, followCard, trump) {
  // Returns 0 when the leader holds the trick, 1 when the follower takes
  // it. Exact ties (Storm on Storm) stay with the leader: first lantern
  // lit keeps the water.
  const led = ledSuitOf(leadCard, trump);
  const a = strength(leadCard, null, trump);
  const b = strength(followCard, led, trump);
  return b > a ? 1 : 0;
}

export function trickPoints(leadCard, followCard, winnerCard, trump) {
  // Printed worth of both cards, plus the trump bonus when the winning
  // card itself is trump suit (Storm/Anchor earn their worth instead).
  let points = leadCard.worth + followCard.worth;
  if (winnerCard.kind === 'suit' && winnerCard.suit === trump) points += TRUMP_BONUS;
  return points;
}

// ---- Captain Maren, the rival -------------------------------------------
// Heuristics, not search: she values points on the table, keeps her
// Storms for fat tricks, dumps low off-suit cards when a trick is lost,
// and leads from strength when her hand is rich. A little seeded jitter
// stops her from being perfectly predictable across matches.

function cardValue(card, trump) {
  // Rough keeping-value: what it costs Maren to spend this card.
  if (card.kind === 'storm') return 26;
  if (card.kind === 'anchor') return 24;
  if (card.kind === 'beacon') return 15;
  if (card.suit === trump) return 9 + card.rank * 1.6;
  return card.rank;
}

export function chooseAiCard(hand, ledCard, trump, rng, mood = 0) {
  const legal = legalCards(hand, ledCard, trump);
  const jitter = () => (rng() - 0.5) * 2.2;

  if (!ledCard) {
    // Leading: probe with a middling card early, press with trump or a
    // high suit card when the hand is strong. Never lead Anchor cold.
    const scored = legal.map((card) => {
      let score = cardValue(card, trump) + jitter() + mood;
      if (card.kind === 'anchor') score -= 30;
      if (card.kind === 'storm') score -= 12;
      if (card.kind === 'suit' && card.rank >= 5) score += 3;
      if (card.kind === 'suit' && card.rank <= 2) score -= 2;
      return { card, score };
    });
    scored.sort((a, b) => b.score - a.score);
    // Usually her best lead, sometimes the runner-up: readable, not robotic.
    return rng() < 0.78 || scored.length === 1 ? scored[0].card : scored[1].card;
  }

  const led = ledSuitOf(ledCard, trump);
  const leadStrength = strength(ledCard, null, trump);
  const winners = legal.filter((c) => strength(c, led, trump) > leadStrength);
  const pot = ledCard.worth + 4; // points at stake, roughly

  if (winners.length > 0) {
    // Cheapest card that still takes it; but let cheap tricks go when
    // the only winner is a treasure and the pot is thin.
    winners.sort((a, b) => cardValue(a, trump) - cardValue(b, trump));
    const cheapest = winners[0];
    const overpay = cardValue(cheapest, trump) > pot + 13;
    if (!overpay || rng() < 0.25) return cheapest;
  }
  // Trick is lost or not worth taking: shed the least valuable legal card,
  // preferring to keep trump and specials for later water.
  const sorted = legal.slice().sort((a, b) => cardValue(a, trump) + jitter() - (cardValue(b, trump)));
  return sorted[0];
}

export const MAREN_LINES = {
  start: [
    'Mind the tide, friend. It minds nobody.',
    'Six cards, one lantern. Show me your weather.',
    'I have held this harbor thirty winters. Your move.',
  ],
  aiTrick: [
    'The harbor provides.',
    'That one was mine before you played it.',
    'Aye. The lanterns lean my way.',
    'Collected. Next.',
  ],
  playerTrick: [
    'Hmph. A fair catch.',
    'Luck, or reading the water? We shall see.',
    'Take it. I have deeper pockets.',
    'Bold. The gulls approve.',
  ],
  storm: [
    'Storm water! Hold your hat.',
    'That is harbor weather, that is.',
  ],
  anchor: ['Anchor down. Nothing moves that.', 'Iron beats weather, friend.'],
  beacon: ['Beacon lit — now I see your hand too.', 'Light on the water. No hiding now.'],
  streak: ['Three in a row? The lanterns are gossiping.', 'A streak. I shall have to spoil it.'],
  roundWin: ['The round is mine. The night is young.', 'Count your points, then count mine.'],
  roundLose: ['You take the round. Do not preen.', 'A round to you. The tide turns, always.'],
  matchWin: ['The harbor keeps its captain. Come back at dusk.', 'A good duel. The lanterns were mine tonight.'],
  matchLose: ['Well played. The harbor is yours tonight.', 'Beaten fair. I shall polish my lanterns.'],
};
