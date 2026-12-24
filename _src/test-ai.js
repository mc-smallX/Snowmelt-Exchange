'use strict';

const assert = require('node:assert/strict');
const E = require('./engine.js');
const AI = require('./ai.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    console.error(`FAIL  ${name}`);
    throw error;
  }
}

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function publicBoard(seed) {
  const rng = seededRng(seed || 1);
  const state = E.createGame({
    playerCount: 4,
    names: ['Human', 'Spirit A', 'Spirit B', 'Spirit C'],
    startPlayer: 0,
    rng
  });
  for (const gift of state.gifts) {
    gift.owner = null;
    gift.status = 'intact';
    gift.value = gift.baseValue;
    gift.exposure = 0;
    gift.thefts = 0;
    gift.freshOpen = false;
    gift.freshBreak = false;
    gift.sealedFrom = null;
  }
  state.pile = [];
  // Active AI (seat 1): own intact + own opened.
  Object.assign(state.gifts[0], { owner: 1, packaging: 'thin', baseValue: 7, value: 7 });
  Object.assign(state.gifts[1], { owner: 1, packaging: 'thermal', baseValue: 5, value: 4, status: 'opened', exposure: 1 });
  // Human target.
  Object.assign(state.gifts[2], { owner: 0, packaging: 'thin', baseValue: 6, value: 5, status: 'opened', exposure: 2 });
  // Other AI target.
  Object.assign(state.gifts[3], { owner: 2, packaging: 'thin', baseValue: 6, value: 5, status: 'opened', exposure: 2 });
  // Another AI gift, hidden.
  Object.assign(state.gifts[4], { owner: 3, packaging: 'thermal', baseValue: 4, value: 4 });
  // Two pile gifts.
  state.pile = [9, 10];
  state.players.forEach((p) => { p.coupons = 1; });
  state.round = 3;
  state.roundsLeft = 6;
  state.roundStart = 0;
  state.actionIndex = 1;
  state.active = 1;
  state.phase = 'await';
  state.logs = [];
  return state;
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

test('AI sees only public values: changing hidden base values changes no candidate score', () => {
  const a = publicBoard(11);
  const b = cloneState(a);
  for (const gift of b.gifts) {
    if (gift.status === 'intact') {
      gift.baseValue = gift.packaging === 'thin' ? 1 : 6;
      gift.value = gift.baseValue;
    }
  }
  const fixed = () => 0.5;
  const ca = AI.candidates(a, { rng: fixed, humanId: 0, preset: 'gentle' });
  const cb = AI.candidates(b, { rng: fixed, humanId: 0, preset: 'gentle' });
  const normalize = (c) => c.list
    .map((x) => ({ action: x.action, giftId: x.giftId, score: +x.score.toFixed(8) }))
    .sort((x, y) => (x.action + String(x.giftId)).localeCompare(y.action + String(y.giftId)));
  assert.deepEqual(normalize(ca), normalize(cb));
});

test('AI prefers an identical AI-owned target over the human-owned target', () => {
  const state = publicBoard(12);
  state.gifts[0].owner = 1; // active AI keeps one unsealed gift
  state.gifts[4].owner = 3;
  state.gifts[0].status = 'sealed';
  state.gifts[4].status = 'sealed';
  const counted = AI.candidates(state, { rng: () => 0.5, humanId: 0, preset: 'gentle' });
  const swaps = counted.list.filter((c) => c.action === 'swap');
  const humanTarget = swaps.find((c) => c.giftId === 3);
  const aiTarget = swaps.find((c) => c.giftId === 4);
  assert.ok(humanTarget && aiTarget, 'both identical targets should be candidates');
  const diff = aiTarget.score - humanTarget.score;
  assert.ok(Math.abs(diff - AI.PRESETS.gentle.humanTargetPenalty) < 1e-9, `unexpected penalty ${diff}`);
});

test('AI actions are always legal; all-AI games complete', () => {
  let games = 0;
  let moves = 0;
  const actionSeen = new Set();
  for (let seed = 1; seed <= 200; seed += 1) {
    const rng = seededRng(seed * 41 + 7);
    const state = E.createGame({ playerCount: 2 + (seed % 3), startPlayer: seed % 2, rng });
    E.beginTurn(state);
    let guard = 0;
    while (!state.gameOver) {
      guard += 1;
      if (guard > 500) throw new Error('loop');
      if (state.phase === 'await') {
        const move = AI.chooseMove(state, { rng, humanId: -1, role: 'ai', preset: 'gentle' });
        assert.ok(move, 'AI must choose in await phase');
        const check = E.validateAction(state, move.action, move.giftId);
        assert.equal(check.ok, true, check.reason);
        const res = E.applyAction(state, move.action, move.giftId);
        assert.equal(res.ok, true, res.reason);
        actionSeen.add(move.action);
        moves += 1;
      }
      E.advanceTurn(state, { rng });
    }
    assert.equal(state.round, 8);
    assert.equal(state.roundsLeft, 0);
    games += 1;
  }
  assert.equal(games, 200);
  assert.ok(moves > 1000);
  assert.ok(actionSeen.size >= 3, 'AI should use a varied set of actions');
});

test('Human-favored calibration: strong human proxy clearly beats fair 25% in 4-player', () => {
  const games = 1200;
  let wins = 0;
  for (let i = 1; i <= games; i += 1) {
    const rng = seededRng(i * 7919 + 13);
    const state = E.createGame({
      playerCount: 4,
      names: ['Human', 'Spirit A', 'Spirit B', 'Spirit C'],
      rng
    });
    E.beginTurn(state);
    let guard = 0;
    while (!state.gameOver) {
      guard += 1;
      if (guard > 500) throw new Error('loop');
      if (state.phase === 'await') {
        const move = state.active === 0
          ? AI.chooseAsHuman(state, { rng, humanId: 0 })
          : AI.chooseMove(state, { rng, humanId: 0, role: 'ai', preset: 'gentle' });
        const res = E.applyAction(state, move.action, move.giftId);
        assert.equal(res.ok, true, res.reason);
      }
      E.advanceTurn(state, { rng });
    }
    if (state.settlement.winnerId === 0) wins += 1;
  }
  const rate = wins / games;
  assert.ok(rate > 0.42, `human proxy win rate too low: ${rate.toFixed(3)}`);
});

console.log(`\n全部通过：${passed} 项雪灵测试`);
