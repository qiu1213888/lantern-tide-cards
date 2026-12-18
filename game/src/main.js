// Lantern Tide — a night-harbor trick-taking duel against Captain Maren.
//
// You and Maren each hold six cards from a 28-card harbor deck (Lantern,
// Tide, Gull and Rope, ranks 1-6, plus two Storms, an Anchor and a
// Beacon). A trump suit is flipped each round. The trick winner scores
// the printed worth of both cards (+2 if the winning card is trump, +5
// for a three-trick streak), leads the next trick, and both hands draw
// back up from the deck. First to 110 at a round's end takes the match.
//
// Controls: click a glowing card, or use Left/Right (or A/D) plus Enter;
// number keys 1-9 select a card. H help, M mute, Esc pause, R restart.
// Everything is drawn in code; the game runs offline from static files.

import { makeRng, pick, seedFromLocation } from './random.js';
import { HarborAudio } from './audio.js';
import {
  SUITS, HAND_SIZE, MATCH_TARGET, STREAK_BONUS,
  dealRound, sortHand, legalCards, trickWinner, trickPoints,
  chooseAiCard, cardLabel, suitOf, MAREN_LINES,
} from './engine.js';
import {
  W, H, roundRect, drawHarbor, drawTable, drawMaren, drawCard,
  drawGlyph, drawPill, text,
} from './art.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').style.display = 'none';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const audio = new HarborAudio();

const PLAYER = 0;
const MAREN = 1;

// Layout anchors shared by drawing, animation and hit-testing.
const HAND_Y = 622;
const HAND_W = 100;
const HAND_H = 142;
const OPP_Y = 126;
const TRICK_Y = 380;
const DECK_POS = { x: 312, y: TRICK_Y };
const PILE_POS = [{ x: 972, y: 462 }, { x: 972, y: 298 }];

const state = {
  screen: 'title', // title | play | roundEnd | matchEnd
  help: false,
  paused: false,
  frozen: false, // screenshot staging: no timers advance
  seed: seedFromLocation(),
  rng: null,
  round: 1,
  trickNo: 1,
  trump: 'lantern',
  trumpCard: null,
  deck: [],
  hands: [[], []],
  scores: [0, 0],
  roundScores: [0, 0],
  tricksWon: [0, 0],
  streak: [0, 0],
  bestStreak: 0,
  leader: PLAYER,
  table: [null, null], // card each side has committed to this trick
  phase: 'idle', // idle | awaitPlayer | aiTurn | trickShow | collecting
  selected: 0,
  hover: -1,
  message: '',
  messageUntil: 0,
  speech: '',
  speechUntil: 0,
  revealUntilTrick: -1, // Beacon: Maren's hand face-up while trickNo <= this
  winner: null,
  flyers: [], // cards animating between positions
  popups: [], // floating score labels
  particles: [],
  timers: [], // {at, fn} on the game clock
  clock: 0,
  buttons: [],
  lastTrick: null,
};

function say(line, seconds = 3.2) {
  state.speech = line;
  state.speechUntil = state.clock + seconds * 1000;
}

function note(msg, seconds = 2.4) {
  state.message = msg;
  state.messageUntil = state.clock + seconds * 1000;
}

function after(ms, fn) {
  if (state.frozen) return;
  state.timers.push({ at: state.clock + ms, fn });
}

// ---- Match flow ----------------------------------------------------------

function newMatch(seed) {
  state.seed = seed >>> 0;
  state.rng = makeRng(state.seed);
  state.round = 1;
  state.scores = [0, 0];
  state.tricksWon = [0, 0];
  state.bestStreak = 0;
  state.winner = null;
  startRound(MAREN); // the captain leads the first round on her harbor
  state.screen = 'play';
  say(pick(state.rng, MAREN_LINES.start), 4);
}

function startRound(firstLeader) {
  const dealt = dealRound(state.rng);
  state.deck = dealt.deck;
  state.hands = dealt.hands;
  state.trump = dealt.trump;
  state.trumpCard = dealt.trumpCard;
  state.roundScores = [0, 0];
  state.streak = [0, 0];
  state.trickNo = 1;
  state.leader = firstLeader;
  state.table = [null, null];
  state.lastTrick = null;
  state.revealUntilTrick = -1;
  state.flyers = [];
  state.popups = [];
  state.selected = 0;
  note(`Round ${state.round} — ${suitOf(state.trump).name} is trump`, 3);
  audio.riffle();
  beginTrick();
}

function ledCard() {
  return state.table[state.leader];
}

function playerLegal() {
  return legalCards(state.hands[PLAYER], ledCard(), state.trump);
}

function beginTrick() {
  state.table = [null, null];
  if (state.hands[PLAYER].length === 0 && state.hands[MAREN].length === 0) {
    endRound();
    return;
  }
  if (state.leader === MAREN) {
    state.phase = 'aiTurn';
    after(780, () => aiPlay());
  } else {
    state.phase = 'awaitPlayer';
    selectFirstLegal();
  }
}

function selectFirstLegal() {
  const legal = playerLegal();
  const idx = state.hands[PLAYER].findIndex((c) => legal.includes(c));
  state.selected = idx >= 0 ? idx : 0;
}

function handPos(side, index, count) {
  if (side === PLAYER) {
    const spacing = count > 6 ? 96 : 112;
    return { x: W / 2 + (index - (count - 1) / 2) * spacing, y: HAND_Y };
  }
  const spacing = count > 6 ? 52 : 62;
  return { x: 792 + (index - (count - 1) / 2) * spacing, y: OPP_Y };
}

function trickPos(side) {
  // Leader's card sits left, follower's right, slightly overlapping.
  return side === state.leader ? { x: 578, y: TRICK_Y } : { x: 706, y: TRICK_Y };
}

function fly(card, from, to, faceDown, ms, done) {
  if (state.frozen || ms <= 0) {
    if (done) done();
    return;
  }
  state.flyers.push({ card, from, to, faceDown, t: 0, dur: ms, done });
}

function commitCard(side, card) {
  // Move a card from a hand onto the table (shared by clicks, keys, AI
  // and the instant simulator used for screenshot staging).
  const hand = state.hands[side];
  const index = hand.indexOf(card);
  if (index < 0) return false;
  const from = handPos(side, index, hand.length);
  hand.splice(index, 1);
  state.table[side] = card;
  fly(card, from, trickPos(side), false, 320, null);
  audio.slide();
  after(300, () => audio.slap());
  if (card.kind === 'storm') {
    audio.storm();
    if (side === MAREN) say(pick(state.rng, MAREN_LINES.storm));
  }
  if (card.kind === 'anchor' && side === MAREN) say(pick(state.rng, MAREN_LINES.anchor));
  if (card.kind === 'beacon') {
    audio.beacon();
    if (side === PLAYER) {
      state.revealUntilTrick = state.trickNo + 1;
      note("Beacon lit — Maren's hand is revealed", 3);
    } else {
      say(pick(state.rng, MAREN_LINES.beacon));
    }
  }
  return true;
}

function playerPlay(index) {
  if (state.screen !== 'play' || state.phase !== 'awaitPlayer' || state.paused || state.help) return false;
  const card = state.hands[PLAYER][index];
  if (!card) return false;
  if (!playerLegal().includes(card)) {
    audio.denied();
    const led = ledCard();
    note(led ? `You must follow ${suitOf(led.suit ?? state.trump)?.name ?? 'suit'} if you can` : 'That card cannot be played now');
    return false;
  }
  state.selected = Math.max(0, Math.min(index, state.hands[PLAYER].length - 2));
  commitCard(PLAYER, card);
  if (state.leader === PLAYER) {
    state.phase = 'aiTurn';
    after(820, () => aiPlay());
  } else {
    state.phase = 'trickShow';
    after(1050, resolveTrick);
  }
  return true;
}

function aiPlay() {
  if (state.screen !== 'play' || state.phase !== 'aiTurn') return;
  const mood = state.scores[MAREN] < state.scores[PLAYER] ? 1.5 : 0;
  const card = chooseAiCard(state.hands[MAREN], ledCard(), state.trump, state.rng, mood);
  commitCard(MAREN, card);
  if (state.leader === MAREN) {
    state.phase = 'awaitPlayer';
    selectFirstLegal();
  } else {
    state.phase = 'trickShow';
    after(1050, resolveTrick);
  }
}

function applyTrickScoring() {
  // The scoring core, shared by live play and instant simulation.
  // Returns who took the trick and what it paid.
  const leadSide = state.leader;
  const followSide = 1 - leadSide;
  const lead = state.table[leadSide];
  const follow = state.table[followSide];
  const winnerSide = trickWinner(lead, follow, state.trump) === 0 ? leadSide : followSide;
  const winnerCard = state.table[winnerSide];
  let points = trickPoints(lead, follow, winnerCard, state.trump);
  state.streak[winnerSide] += 1;
  state.streak[1 - winnerSide] = 0;
  if (winnerSide === PLAYER) state.bestStreak = Math.max(state.bestStreak, state.streak[PLAYER]);
  let streakBonus = 0;
  if (state.streak[winnerSide] > 0 && state.streak[winnerSide] % 3 === 0) {
    streakBonus = STREAK_BONUS;
    points += streakBonus;
  }
  state.scores[winnerSide] += points;
  state.roundScores[winnerSide] += points;
  state.tricksWon[winnerSide] += 1;
  state.lastTrick = { leadSide, lead, follow, winnerSide, points, streakBonus };
  return state.lastTrick;
}

function resolveTrick() {
  const result = applyTrickScoring();
  const { winnerSide, points, streakBonus } = result;
  const pile = PILE_POS[winnerSide];
  state.popups.push({
    x: 642, y: TRICK_Y - 118, text: `+${points}`, born: state.clock,
    color: winnerSide === PLAYER ? '#ffd166' : '#9fd8e8',
  });
  if (winnerSide === PLAYER) {
    audio.trickWin();
    if (streakBonus) {
      audio.streakBell();
      say(pick(state.rng, MAREN_LINES.streak));
      burst(642, TRICK_Y - 60, '#ffc65c');
    } else if (state.rng() < 0.45) {
      say(pick(state.rng, MAREN_LINES.playerTrick));
    }
    note(`You take the trick · +${points}${streakBonus ? ' (streak bonus)' : ''}`);
  } else {
    audio.trickLose();
    if (state.rng() < 0.45) say(pick(state.rng, MAREN_LINES.aiTrick));
    note(`Maren takes the trick · +${points}${streakBonus ? ' (streak bonus)' : ''}`);
  }
  state.phase = 'collecting';
  after(620, () => {
    for (const side of [PLAYER, MAREN]) {
      const card = state.table[side];
      if (card) fly(card, trickPos(side), pile, true, 420, null);
    }
    state.table = [null, null];
    after(460, () => {
      drawUp(winnerSide);
      state.leader = winnerSide;
      state.trickNo += 1;
      beginTrick();
    });
  });
}

function drawUp(winnerSide) {
  // Winner draws first, then the loser, while the deck lasts. Hands are
  // re-sorted so suits stay grouped and trump stays on the right.
  for (const side of [winnerSide, 1 - winnerSide]) {
    if (state.deck.length === 0) break;
    const card = state.deck.pop();
    state.hands[side].push(card);
    sortHand(state.hands[side], state.trump);
    const idx = state.hands[side].indexOf(card);
    fly(card, DECK_POS, handPos(side, idx, state.hands[side].length), side === MAREN, 380, null);
  }
  if (state.selected >= state.hands[PLAYER].length) {
    state.selected = Math.max(0, state.hands[PLAYER].length - 1);
  }
}

function endRound() {
  const [you, maren] = state.scores;
  const decided = (you >= MATCH_TARGET || maren >= MATCH_TARGET) && you !== maren;
  if (decided) {
    state.winner = you > maren ? PLAYER : MAREN;
    state.screen = 'matchEnd';
    state.phase = 'idle';
    audio.matchEnd(state.winner === PLAYER);
    say(pick(state.rng, state.winner === PLAYER ? MAREN_LINES.matchLose : MAREN_LINES.matchWin), 6);
    if (state.winner === PLAYER) {
      for (let i = 0; i < 5; i++) burst(240 + i * 200, 180 + (i % 2) * 90, ['#ffc65c', '#2fd4c4', '#ff7a6b'][i % 3]);
    }
  } else {
    state.screen = 'roundEnd';
    state.phase = 'idle';
    audio.roundEnd(state.roundScores[PLAYER] >= state.roundScores[MAREN]);
    say(pick(state.rng, state.roundScores[PLAYER] >= state.roundScores[MAREN]
      ? MAREN_LINES.roundLose : MAREN_LINES.roundWin), 5);
  }
}

function nextRound() {
  state.round += 1;
  startRound(state.round % 2 === 0 ? PLAYER : MAREN);
  state.screen = 'play';
}

function burst(x, y, color) {
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + Math.random() * 0.3;
    const sp = 60 + Math.random() * 150;
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      born: state.clock, life: 1100 + Math.random() * 500, color,
    });
  }
}

// ---- Instant simulation (screenshot staging + tests) ---------------------

function simulateTrickInstant() {
  // Both sides play by the same brain and scoring as the live game,
  // just without animation timers.
  const leadSide = state.leader;
  const followSide = 1 - leadSide;
  const leadCard = chooseAiCard(state.hands[leadSide], null, state.trump, state.rng, 0);
  state.hands[leadSide].splice(state.hands[leadSide].indexOf(leadCard), 1);
  state.table[leadSide] = leadCard;
  const followCard = chooseAiCard(state.hands[followSide], leadCard, state.trump, state.rng, 0);
  state.hands[followSide].splice(state.hands[followSide].indexOf(followCard), 1);
  state.table[followSide] = followCard;
  const result = applyTrickScoring();
  state.table = [null, null];
  drawUp(result.winnerSide);
  state.leader = result.winnerSide;
  state.trickNo += 1;
  return result;
}

function simulateMatchInstant(wantWinner) {
  // Re-deal from successive seeds until the simulated match ends with
  // the requested winner, so win/loss screenshots show a real result.
  for (let attempt = 0; attempt < 80; attempt++) {
    newMatch(state.seed + attempt * 7919);
    let guard = 0;
    while (state.screen === 'play' && guard++ < 400) {
      if (state.hands[PLAYER].length === 0 && state.hands[MAREN].length === 0) {
        endRound();
        if (state.screen === 'roundEnd') nextRound();
      } else {
        simulateTrickInstant();
      }
    }
    if (state.winner === wantWinner) return true;
  }
  return false;
}

function stageShot(kind) {
  state.frozen = true;
  if (kind === 'title') {
    state.screen = 'title';
    return;
  }
  if (kind === 'win' || kind === 'loss') {
    simulateMatchInstant(kind === 'win' ? PLAYER : MAREN);
    return;
  }
  // cover: a rich mid-match moment — five tricks played for real, then
  // Maren leads and it is the player's turn to answer.
  newMatch(state.seed);
  for (let i = 0; i < 5; i++) simulateTrickInstant();
  state.leader = MAREN;
  const lead = chooseAiCard(state.hands[MAREN], null, state.trump, state.rng, 0);
  state.hands[MAREN].splice(state.hands[MAREN].indexOf(lead), 1);
  state.table = [null, lead];
  state.phase = 'awaitPlayer';
  state.revealUntilTrick = state.trickNo; // Beacon memory: her hand shows
  selectFirstLegal();
  say('Your answer, friend. The lanterns are watching.', 999);
  note(`Maren leads ${cardLabel(lead)} — follow suit if you can`, 999);
}

// ---- Drawing -------------------------------------------------------------

function mood() {
  if (state.scores[MAREN] > state.scores[PLAYER] + 8) return 1;
  if (state.scores[PLAYER] > state.scores[MAREN] + 8) return -1;
  return 0;
}

function button(id, x, y, w, h, label, opts = {}) {
  state.buttons.push({ id, x, y, w, h });
  const hovered = state.mouse && state.mouse.x >= x && state.mouse.x <= x + w
    && state.mouse.y >= y && state.mouse.y <= y + h;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = hovered ? 16 : 8;
  ctx.shadowOffsetY = 3;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  if (opts.primary) {
    grad.addColorStop(0, hovered ? '#ffd98a' : '#ffc65c');
    grad.addColorStop(1, '#e09a2b');
  } else {
    grad.addColorStop(0, hovered ? '#1d4a63' : '#14374e');
    grad.addColorStop(1, '#0d2a3e');
  }
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = opts.primary ? '#8a5a10' : 'rgba(160,210,230,0.55)';
  ctx.lineWidth = 1.8;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    size: opts.size || 20, bold: true,
    color: opts.primary ? '#4a2f04' : '#eaf4fb',
  });
  ctx.restore();
}

function scoreBar(x, y, w, value, color, label, alignRight) {
  drawPill(ctx, x, y, w, 16, 'rgba(6,24,38,0.72)', 'rgba(160,210,230,0.4)');
  const frac = Math.max(0, Math.min(1, value / MATCH_TARGET));
  if (frac > 0) {
    ctx.save();
    roundRect(ctx, x + 2, y + 2, (w - 4) * frac, 12, 6);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + 2, w - 4, 12);
    ctx.restore();
  }
  text(ctx, label, alignRight ? x + w : x, y - 13, {
    size: 15, bold: true, color: '#eaf4fb', align: alignRight ? 'right' : 'left',
  });
}

function drawHud(t) {
  // Top strip: scores with progress to the target, round/trick, trump,
  // and the three small control buttons.
  ctx.fillStyle = 'rgba(4,18,30,0.66)';
  ctx.fillRect(0, 0, W, 58);
  ctx.strokeStyle = 'rgba(255,198,92,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 58);
  ctx.lineTo(W, 58);
  ctx.stroke();

  text(ctx, 'LANTERN TIDE', 24, 29, { size: 19, bold: true, color: '#ffc65c', align: 'left' });
  scoreBar(196, 30, 210, state.scores[PLAYER], '#ffc65c', `You  ${state.scores[PLAYER]}`, false);
  scoreBar(874, 30, 210, state.scores[MAREN], '#2fd4c4', `${state.scores[MAREN]}  Maren`, true);
  text(ctx, `first to ${MATCH_TARGET}`, 712, 18, { size: 13.5, color: 'rgba(220,238,248,0.8)' });
  text(ctx, `Round ${state.round} · Trick ${Math.min(state.trickNo, 14)} of 14`, 712, 40, {
    size: 16, bold: true, color: '#eaf4fb',
  });

  // Trump indicator with the suit glyph.
  const trumpSuit = suitOf(state.trump);
  drawPill(ctx, 420, 12, 146, 34, 'rgba(6,24,38,0.8)', trumpSuit.color);
  drawGlyph(ctx, trumpSuit.glyph, 444, 29, 26, trumpSuit.color, trumpSuit.deep);
  text(ctx, `${trumpSuit.name} trump`, 512, 29, { size: 15.5, bold: true, color: '#fff3d6' });

  button('help', 1104, 11, 38, 36, '?', { size: 19 });
  button('mute', 1150, 11, 38, 36, audio.muted ? '✕' : '♪', { size: 18 });
  button('pause', 1196, 11, 38, 36, state.paused ? '▶' : '❚❚', { size: 14 });
  void t;
}

function drawSpeech() {
  if (!state.speech || state.clock > state.speechUntil) return;
  const x = 302;
  const y = 68;
  const w = 300;
  ctx.save();
  ctx.fillStyle = 'rgba(255,248,232,0.96)';
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 12;
  roundRect(ctx, x, y, w, 52, 14);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.moveTo(x + 26, y + 48);
  ctx.lineTo(x + 6, y + 66);
  ctx.lineTo(x + 52, y + 50);
  ctx.closePath();
  ctx.fill();
  // Wrap to two lines at most.
  const words = state.speech.split(' ');
  const lines = [''];
  for (const word of words) {
    const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (trial.length > 34 && lines.length < 2) lines.push(word);
    else lines[lines.length - 1] = trial;
  }
  lines.forEach((line, i) => {
    text(ctx, line, x + w / 2, y + (lines.length === 1 ? 27 : 17 + i * 21), {
      size: 16.5, color: '#33424e', font: 'italic Georgia, serif',
    });
  });
  ctx.restore();
}

function drawOpponent(t) {
  drawMaren(ctx, 252, 140, t, mood());
  drawPill(ctx, 176, 196, 152, 30, 'rgba(6,24,38,0.78)', 'rgba(47,212,196,0.6)');
  text(ctx, `Captain Maren · ${state.scores[MAREN]}`, 252, 211, { size: 15, bold: true, color: '#c9f2ec' });
  drawSpeech();

  const hand = state.hands[MAREN];
  const revealed = state.trickNo <= state.revealUntilTrick && state.screen === 'play';
  hand.forEach((card, i) => {
    const pos = handPos(MAREN, i, hand.length);
    const angle = (i - (hand.length - 1) / 2) * 0.045;
    if (revealed) {
      drawCard(ctx, card, pos.x, pos.y, 76, 108, { angle, trump: card.suit === state.trump });
    } else {
      drawCard(ctx, card, pos.x, pos.y, 76, 108, { angle, faceDown: true });
    }
  });
  if (revealed && hand.length) {
    text(ctx, 'Beacon reveals her hand', 792, 196, { size: 14.5, bold: true, color: '#8be9a8' });
  }
}

function drawDeckAndPiles() {
  // Trump card peeking from under the deck, deck back on top, count below.
  if (state.trumpCard) {
    drawCard(ctx, state.trumpCard, DECK_POS.x + 46, DECK_POS.y + 6, 84, 118, {
      angle: 0.16, trump: true,
    });
  }
  if (state.deck.length > 0) {
    drawCard(ctx, state.deck[0], DECK_POS.x - 3, DECK_POS.y - 4, 84, 118, { faceDown: true });
    drawCard(ctx, state.deck[0], DECK_POS.x, DECK_POS.y, 84, 118, { faceDown: true });
  }
  drawPill(ctx, DECK_POS.x - 62, DECK_POS.y + 72, 150, 28, 'rgba(6,24,38,0.78)', 'rgba(255,198,92,0.5)');
  text(ctx, state.deck.length ? `Deck · ${state.deck.length} cards` : 'Deck empty', DECK_POS.x + 13, DECK_POS.y + 86, {
    size: 14.5, bold: true, color: '#ffe9bb',
  });

  for (const side of [PLAYER, MAREN]) {
    const pile = PILE_POS[side];
    for (let i = 0; i < Math.min(3, state.tricksWon[side]); i++) {
      drawCard(ctx, { kind: 'suit', suit: 'tide', rank: 1, worth: 1 },
        pile.x + i * 4 - 4, pile.y - i * 3, 62, 88, { faceDown: true, angle: (i - 1) * 0.09 });
    }
    drawPill(ctx, pile.x - 66, pile.y + 52, 132, 27, 'rgba(6,24,38,0.78)',
      side === PLAYER ? 'rgba(255,198,92,0.55)' : 'rgba(47,212,196,0.55)');
    text(ctx, `${side === PLAYER ? 'Your' : "Maren's"} tricks · ${state.tricksWon[side]}`,
      pile.x, pile.y + 66, { size: 14, bold: true, color: '#eaf4fb' });
    if (state.streak[side] >= 2) {
      text(ctx, `streak ×${state.streak[side]}`, pile.x, pile.y - 72, {
        size: 15, bold: true, color: '#ffc65c',
      });
    }
  }
}

function drawTrick() {
  // Turn banner above the compass rose.
  let banner = '';
  if (state.phase === 'awaitPlayer') {
    banner = state.leader === PLAYER ? 'Your lead — play a card' : 'Your answer — follow suit if you can';
  } else if (state.phase === 'aiTurn') {
    banner = state.leader === MAREN ? 'Maren leads…' : 'Maren answers…';
  } else if (state.phase === 'trickShow' || state.phase === 'collecting') {
    banner = state.lastTrick && state.phase === 'collecting'
      ? (state.lastTrick.winnerSide === PLAYER ? 'Your trick!' : "Maren's trick")
      : '…';
  }
  if (banner) {
    drawPill(ctx, 640 - 190, 238, 380, 34, 'rgba(6,24,38,0.8)', 'rgba(255,198,92,0.55)');
    text(ctx, banner, 640, 255, { size: 17, bold: true, color: '#fff3d6' });
  }

  for (const side of [state.leader, 1 - state.leader]) {
    const card = state.table[side];
    if (!card) continue;
    const pos = trickPos(side);
    const flying = state.flyers.some((f) => f.card === card);
    if (!flying) {
      drawCard(ctx, card, pos.x, pos.y, 108, 152, {
        angle: side === state.leader ? -0.05 : 0.05,
        trump: card.suit === state.trump,
        lift: true,
      });
    }
    text(ctx, side === PLAYER ? 'You' : 'Maren', pos.x, pos.y + 94, {
      size: 15, bold: true, color: side === PLAYER ? '#ffd166' : '#9fd8e8',
    });
  }
  if (!state.table[PLAYER] && !state.table[MAREN] && state.phase === 'awaitPlayer' && state.leader === PLAYER) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,220,160,0.5)';
    ctx.setLineDash([7, 7]);
    ctx.lineWidth = 2;
    roundRect(ctx, 578 - 54, TRICK_Y - 76, 108, 152, 12);
    ctx.stroke();
    ctx.restore();
    text(ctx, 'lead here', 578, TRICK_Y, { size: 15, color: 'rgba(255,233,187,0.85)' });
  }
}

function drawPlayerHand() {
  const hand = state.hands[PLAYER];
  const legal = state.phase === 'awaitPlayer' ? playerLegal() : [];
  hand.forEach((card, i) => {
    const pos = handPos(PLAYER, i, hand.length);
    const isSel = i === state.selected && state.phase === 'awaitPlayer';
    const isHover = i === state.hover;
    const lift = isSel ? 24 : isHover ? 12 : 0;
    const angle = (i - (hand.length - 1) / 2) * 0.035;
    const flying = state.flyers.some((f) => f.card === card);
    if (flying) return;
    drawCard(ctx, card, pos.x, pos.y - lift, HAND_W, HAND_H, {
      angle,
      lift: isSel || isHover,
      trump: card.suit === state.trump,
      dim: state.phase === 'awaitPlayer' && !legal.includes(card),
      glow: isSel ? '#ffc65c' : (legal.includes(card) && state.phase === 'awaitPlayer' ? 'rgba(255,220,150,0.55)' : null),
    });
    if (state.phase === 'awaitPlayer') {
      text(ctx, String(i + 1), pos.x, pos.y + HAND_H / 2 + 12 - lift * 0.4, {
        size: 13, bold: true, color: isSel ? '#ffc65c' : 'rgba(220,238,248,0.75)',
      });
    }
  });
  drawPill(ctx, 104, 664, 184, 30, 'rgba(6,24,38,0.78)', 'rgba(255,198,92,0.55)');
  text(ctx, `You · ${state.scores[PLAYER]} pts`, 196, 679, { size: 15.5, bold: true, color: '#ffe9bb' });
  text(ctx, '← → select · Enter play · H help · M mute', 1096, 679, {
    size: 13.5, color: 'rgba(220,238,248,0.8)',
  });
}

function drawFlyers() {
  for (const f of state.flyers) {
    const k = Math.min(1, f.t / f.dur);
    const ease = 1 - Math.pow(1 - k, 3);
    const x = f.from.x + (f.to.x - f.from.x) * ease;
    const y = f.from.y + (f.to.y - f.from.y) * ease - Math.sin(ease * Math.PI) * 34;
    const w = 84 + (108 - 84) * ease;
    drawCard(ctx, f.card, x, y, w, w * 1.41, {
      faceDown: f.faceDown, angle: (1 - ease) * 0.12, lift: true,
      trump: f.card.suit === state.trump,
    });
  }
}

function drawPopupsAndParticles() {
  for (const p of state.popups) {
    const age = state.clock - p.born;
    const alpha = Math.max(0, 1 - age / 1500);
    text(ctx, p.text, p.x, p.y - age * 0.045, {
      size: 34, bold: true, color: p.color, alpha,
    });
  }
  for (const p of state.particles) {
    const age = state.clock - p.born;
    const alpha = Math.max(0, 1 - age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, 6.29);
    ctx.fill();
    ctx.restore();
  }
}

function drawMessage() {
  if (!state.message || state.clock > state.messageUntil) return;
  drawPill(ctx, 640 - 270, 494, 540, 32, 'rgba(6,24,38,0.82)', 'rgba(160,210,230,0.45)');
  text(ctx, state.message, 640, 510, { size: 15.5, color: '#eaf4fb' });
}

function panel(x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, 'rgba(13,44,64,0.97)');
  grad.addColorStop(1, 'rgba(7,28,44,0.97)');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,198,92,0.65)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 22);
  ctx.stroke();
  ctx.restore();
}

function drawTitle(t) {
  drawHarbor(ctx, t);
  drawTable(ctx, t);
  ctx.fillStyle = 'rgba(3,14,26,0.45)';
  ctx.fillRect(0, 0, W, H);

  // A fan of harbor cards under the title, gently swaying.
  const fan = [
    { kind: 'suit', suit: 'lantern', rank: 6, worth: 6 },
    { kind: 'suit', suit: 'tide', rank: 5, worth: 5 },
    { kind: 'storm', suit: null, rank: 0, worth: 10 },
    { kind: 'suit', suit: 'gull', rank: 6, worth: 6 },
    { kind: 'suit', suit: 'rope', rank: 4, worth: 4 },
  ];
  fan.forEach((card, i) => {
    const sway = Math.sin(t * 0.0012 + i * 0.7) * 4;
    drawCard(ctx, card, 640 + (i - 2) * 118, 408 + Math.abs(i - 2) * 16 + sway, 108, 152, {
      angle: (i - 2) * 0.13, lift: true,
    });
  });

  text(ctx, 'LANTERN TIDE', 640, 148, { size: 84, bold: true, color: '#ffc65c' });
  text(ctx, 'a night-harbor trick duel against Captain Maren', 640, 202, {
    size: 24, color: '#eaf4fb', font: 'italic Georgia, serif',
  });
  drawGlyph(ctx, 'lantern', 268, 148, 54, '#ffb84d', '#8a4d12');
  drawGlyph(ctx, 'lantern', 1012, 148, 54, '#ffb84d', '#8a4d12');
  text(ctx, `Follow suit, hoard your Storms, and be first to ${MATCH_TARGET} points.`, 640, 246, {
    size: 19, color: 'rgba(234,244,251,0.92)',
  });

  button('play', 640 - 150, 538, 300, 62, '▶  Play the duel', { primary: true, size: 24 });
  button('howto', 640 - 110, 616, 220, 48, 'How to play  (H)', { size: 18 });
  text(ctx, 'Mouse or keyboard · ← → + Enter · 1-9 select · works fully offline', 640, 694, {
    size: 14.5, color: 'rgba(220,238,248,0.75)',
  });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(3,14,26,0.72)';
  ctx.fillRect(0, 0, W, H);
  panel(240, 66, 800, 588);
  text(ctx, 'How to play Lantern Tide', 640, 112, { size: 34, bold: true, color: '#ffc65c' });
  const lines = [
    'You and Captain Maren hold 6 cards each. A trump suit is flipped',
    'from the deck each round; the trick winner leads the next trick',
    'and both of you draw back up. A round lasts 14 tricks.',
    '',
    'Follow the led suit if you hold it — glowing cards are legal.',
    'Highest card of the led suit wins, unless a trump card is played:',
    'any trump beats any plain suit. The winner scores the printed',
    'worth of both cards, +2 if the winning card is trump, and +5',
    'for every third trick won in a row.',
    '',
    'Storm (10) is wild trump and beats every suit card.',
    'Anchor (8) is the only card that beats a Storm.',
    'Beacon (6) counts as rank 7 of the led suit — and when you',
    "play it, Maren's hand is revealed for two tricks.",
    '',
    `First to ${MATCH_TARGET} points at the end of a round wins the match.`,
    'Click a card, or ← → to select and Enter to play. 1-9 selects.',
    'H help · M mute · Esc pause · R restart match.',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 640, 156 + i * 26.5, { size: 18.5, color: '#eaf4fb' });
  });
  button('closeHelp', 640 - 100, 592, 200, 46, 'Back  (H)', { primary: true, size: 18 });
}

function drawRoundEnd(t) {
  drawPlayScene(t);
  ctx.fillStyle = 'rgba(3,14,26,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(390, 150, 500, 420);
  const youWonRound = state.roundScores[PLAYER] >= state.roundScores[MAREN];
  text(ctx, `Round ${state.round} complete`, 640, 208, { size: 38, bold: true, color: '#ffc65c' });
  text(ctx, youWonRound ? 'You take the round' : 'Maren takes the round', 640, 250, {
    size: 21, color: '#eaf4fb', font: 'italic Georgia, serif',
  });
  text(ctx, `This round    You ${state.roundScores[PLAYER]}  ·  ${state.roundScores[MAREN]} Maren`, 640, 308, { size: 21, color: '#eaf4fb' });
  text(ctx, `Match score   You ${state.scores[PLAYER]}  ·  ${state.scores[MAREN]} Maren`, 640, 346, { size: 23, bold: true, color: '#fff3d6' });
  scoreBar(470, 396, 340, state.scores[PLAYER], '#ffc65c', `You — first to ${MATCH_TARGET}`, false);
  scoreBar(470, 442, 340, state.scores[MAREN], '#2fd4c4', 'Maren', false);
  text(ctx, state.speech, 640, 492, { size: 16.5, color: 'rgba(234,244,251,0.9)', font: 'italic Georgia, serif' });
  button('nextRound', 640 - 140, 512, 280, 54, `Deal round ${state.round + 1}  ▶`, { primary: true, size: 21 });
}

function drawMatchEnd(t) {
  drawHarbor(ctx, t);
  drawTable(ctx, t);
  const won = state.winner === PLAYER;
  ctx.fillStyle = won ? 'rgba(20,26,8,0.38)' : 'rgba(3,14,26,0.58)';
  ctx.fillRect(0, 0, W, H);
  drawMaren(ctx, 252, 300, t, won ? -1 : 1);
  panel(400, 108, 560, 500);
  text(ctx, won ? '★  VICTORY  ★' : 'THE TIDE TURNS', 680, 176, {
    size: 52, bold: true, color: won ? '#ffc65c' : '#9fd8e8',
  });
  text(ctx, won ? 'The harbor lanterns are yours tonight.' : 'Captain Maren keeps her harbor — this time.', 680, 224, {
    size: 19, color: '#eaf4fb', font: 'italic Georgia, serif',
  });
  text(ctx, `Final score   You ${state.scores[PLAYER]}  ·  ${state.scores[MAREN]} Maren`, 680, 282, {
    size: 27, bold: true, color: '#fff3d6',
  });
  const rows = [
    ['Rounds played', String(state.round)],
    ['Tricks won', `${state.tricksWon[PLAYER]}  ·  ${state.tricksWon[MAREN]}`],
    ['Your best streak', `×${state.bestStreak}`],
    ['Target', `${MATCH_TARGET} points`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 336 + i * 40;
    text(ctx, label, 520, y, { size: 19, color: 'rgba(234,244,251,0.85)', align: 'left' });
    text(ctx, value, 840, y, { size: 19, bold: true, color: '#eaf4fb', align: 'right' });
  });
  text(ctx, `"${state.speech}"`, 680, 512, {
    size: 16.5, color: 'rgba(234,244,251,0.9)', font: 'italic Georgia, serif',
  });
  button('again', 680 - 250, 540, 240, 54, '↻  Play again', { primary: true, size: 21 });
  button('toTitle', 680 + 10, 540, 240, 54, 'Title screen', { size: 20 });
  drawPopupsAndParticles();
}

function drawPlayScene(t) {
  drawHarbor(ctx, t);
  drawTable(ctx, t);
  drawOpponent(t);
  drawDeckAndPiles();
  drawTrick();
  drawPlayerHand();
  drawFlyers();
  drawMessage();
  drawPopupsAndParticles();
  drawHud(t);
}

function draw(t) {
  state.buttons = [];
  if (state.screen === 'title') drawTitle(t);
  else if (state.screen === 'matchEnd') drawMatchEnd(t);
  else if (state.screen === 'roundEnd') drawRoundEnd(t);
  else drawPlayScene(t);

  if (state.paused && state.screen === 'play') {
    ctx.fillStyle = 'rgba(3,14,26,0.66)';
    ctx.fillRect(0, 0, W, H);
    panel(490, 250, 300, 220);
    text(ctx, 'Paused', 640, 312, { size: 38, bold: true, color: '#ffc65c' });
    text(ctx, 'The tide waits for no one —', 640, 356, { size: 16.5, color: '#eaf4fb' });
    text(ctx, 'but it will wait for you.', 640, 380, { size: 16.5, color: '#eaf4fb' });
    button('resume', 640 - 100, 404, 200, 48, 'Resume  (Esc)', { primary: true, size: 18 });
  }
  if (state.help) drawHelp();
}

// ---- Update loop ---------------------------------------------------------

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (!state.frozen && !state.paused) {
    state.clock += dt;
    // Fire due timers (AI turns, trick resolution, collection).
    const due = state.timers.filter((timer) => timer.at <= state.clock);
    state.timers = state.timers.filter((timer) => timer.at > state.clock);
    for (const timer of due) timer.fn();
    for (const f of state.flyers) f.t += dt;
    const landed = state.flyers.filter((f) => f.t >= f.dur);
    state.flyers = state.flyers.filter((f) => f.t < f.dur);
    for (const f of landed) if (f.done) f.done();
    state.popups = state.popups.filter((p) => state.clock - p.born < 1500);
    for (const p of state.particles) {
      p.x += (p.vx * dt) / 1000;
      p.y += (p.vy * dt) / 1000;
      p.vy += (190 * dt) / 1000;
    }
    state.particles = state.particles.filter((p) => state.clock - p.born < p.life);
  }
  draw(state.frozen ? 42000 : now);
  requestAnimationFrame(frame);
}

// ---- Input ---------------------------------------------------------------

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

function cardAt(pos) {
  const hand = state.hands[PLAYER];
  for (let i = hand.length - 1; i >= 0; i--) {
    const p = handPos(PLAYER, i, hand.length);
    const lift = i === state.selected && state.phase === 'awaitPlayer' ? 24 : 0;
    if (Math.abs(pos.x - p.x) <= HAND_W / 2 && Math.abs(pos.y - (p.y - lift)) <= HAND_H / 2) return i;
  }
  return -1;
}

function activateButton(id) {
  audio.unlock();
  audio.tick();
  if (id === 'play' || id === 'again') newMatch((Date.now() % 2147483647) >>> 0);
  else if (id === 'howto') state.help = true;
  else if (id === 'closeHelp') state.help = false;
  else if (id === 'help') state.help = !state.help;
  else if (id === 'mute') audio.setMuted(!audio.muted);
  else if (id === 'pause') state.paused = !state.paused;
  else if (id === 'resume') state.paused = false;
  else if (id === 'nextRound') nextRound();
  else if (id === 'toTitle') state.screen = 'title';
}

canvas.addEventListener('pointermove', (event) => {
  const pos = toGameCoords(event);
  state.mouse = pos;
  state.hover = state.screen === 'play' ? cardAt(pos) : -1;
  if (state.hover >= 0 && state.phase === 'awaitPlayer') state.selected = state.hover;
});

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  canvas.focus();
  const pos = toGameCoords(event);
  state.mouse = pos;
  for (const b of state.buttons) {
    if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      activateButton(b.id);
      return;
    }
  }
  if (state.screen === 'play' && !state.help && !state.paused) {
    const index = cardAt(pos);
    if (index >= 0) {
      state.selected = index;
      playerPlay(index);
    }
  }
});

window.addEventListener('keydown', (event) => {
  audio.unlock();
  const key = event.key;
  if (['ArrowLeft', 'ArrowRight', ' '].includes(key)) event.preventDefault();

  if (key === 'h' || key === 'H') { state.help = !state.help; return; }
  if (key === 'm' || key === 'M') { audio.setMuted(!audio.muted); return; }
  if (state.help) {
    if (key === 'Escape' || key === 'Enter') state.help = false;
    return;
  }
  if (key === 'Escape' && state.screen === 'play') { state.paused = !state.paused; return; }
  if (state.paused) return;
  if ((key === 'r' || key === 'R') && state.screen !== 'title') {
    newMatch((Date.now() % 2147483647) >>> 0);
    return;
  }

  if (state.screen === 'title') {
    if (key === 'Enter' || key === ' ') newMatch((Date.now() % 2147483647) >>> 0);
    return;
  }
  if (state.screen === 'roundEnd') {
    if (key === 'Enter' || key === ' ') nextRound();
    return;
  }
  if (state.screen === 'matchEnd') {
    if (key === 'Enter' || key === ' ') newMatch((Date.now() % 2147483647) >>> 0);
    return;
  }
  if (state.phase !== 'awaitPlayer') return;
  const count = state.hands[PLAYER].length;
  if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
    state.selected = (state.selected + count - 1) % count;
    audio.tick();
  } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
    state.selected = (state.selected + 1) % count;
    audio.tick();
  } else if (key >= '1' && key <= '9') {
    const idx = Number(key) - 1;
    if (idx < count) {
      state.selected = idx;
      audio.tick();
    }
  } else if (key === 'Enter' || key === ' ') {
    playerPlay(state.selected);
  }
});

// ---- Boot ----------------------------------------------------------------

if (SHOT) {
  stageShot(SHOT);
} else {
  // Pre-deal a quiet table behind the title so first paint is complete.
  state.rng = makeRng(state.seed);
  const dealt = dealRound(state.rng);
  state.deck = dealt.deck;
  state.hands = dealt.hands;
  state.trump = dealt.trump;
  state.trumpCard = dealt.trumpCard;
}
canvas.focus();
requestAnimationFrame(frame);

// Test hook: lets automated play drive the real game and read its state.
// It exposes no way to cheat in normal play beyond what the screen shows.
window.LanternTideDebug = {
  state: () => ({
    screen: state.screen,
    phase: state.phase,
    paused: state.paused,
    help: state.help,
    muted: audio.muted,
    round: state.round,
    trickNo: state.trickNo,
    trump: state.trump,
    scores: state.scores.slice(),
    tricksWon: state.tricksWon.slice(),
    deck: state.deck.length,
    hand: state.hands[PLAYER].map(cardLabel),
    opponentCount: state.hands[MAREN].length,
    legal: playerLegal().map((c) => state.hands[PLAYER].indexOf(c)),
    selected: state.selected,
    leader: state.leader,
    table: state.table.map((c) => (c ? cardLabel(c) : null)),
    winner: state.winner,
  }),
  start: (seed) => newMatch(seed >>> 0),
  playIndex: (i) => playerPlay(i),
  suits: SUITS.map((s) => s.id),
  handSize: HAND_SIZE,
};
