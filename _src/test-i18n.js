'use strict';

const assert = require('node:assert/strict');
const E = require('./engine.js');
const I18n = require('./i18n.js');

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

function rngFor(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('English defaults and UI vocabulary exist', () => {
  assert.deepEqual(I18n.defaultNames('en'), ['Red Scarf', 'Spruce', 'Jingle', 'Cookie']);
  assert.equal(I18n.giftName('姜饼', 'en'), 'Gingerbread');
  assert.equal(I18n.giftName('姜饼', 'zh'), '姜饼');
  assert.equal(I18n.decidingText('intact', 'en'), 'Tied on score; more intact unsealed gifts');
  assert.match(I18n.reasonText('没有交换券', 'en'), /No coupon/);
  assert.match(I18n.reasonText('封存已达上限 2 件', 'en'), /already sealed 2/);
});

test('Every generated engine log translates to English without CJK', () => {
  const seenKinds = new Set();
  let safety = 0;
  let blocked = 0;
  let logs = 0;

  for (let seed = 1; seed <= 3000; seed += 1) {
    const count = 2 + (seed % 3);
    const rng = rngFor(seed * 7919 + 13);
    const state = E.createGame({
      playerCount: count,
      names: ['A', 'B', 'C', 'D'].slice(0, count),
      startPlayer: seed % count,
      rng
    });
    E.beginTurn(state);
    let guard = 0;
    while (!state.gameOver && guard < 600) {
      guard += 1;
      if (state.phase === 'safety') safety += 1;
      if (state.phase === 'blocked') blocked += 1;
      if (state.phase === 'await') {
        const legal = E.legalActions(state, state.active);
        const actions = ['draw', 'open', 'swap', 'seal'].filter((action) => legal[action].ok);
        const action = actions[Math.floor(rng() * actions.length)];
        let giftId = null;
        if (action !== 'draw') {
          const ids = E.eligibleGiftIds(state, state.active, action);
          giftId = ids[Math.floor(rng() * ids.length)];
        }
        E.applyAction(state, action, giftId);
      }
      E.advanceTurn(state, { rng });
    }

    for (const entry of state.logs) {
      logs += 1;
      seenKinds.add(entry.kind);
      const view = I18n.translateLogEntry(entry, 'en');
      for (const line of [view.text, ...(view.details || [])]) {
        assert.equal(/[\u4e00-\u9fff]/.test(line), false, `untranslated log: ${line}`);
      }
    }
  }

  assert.ok(logs > 10000, 'should inspect a large number of logs');
  assert.ok(safety > 100, 'should cover Empty-Hand Safety logs');
  assert.ok(blocked > 100, 'should cover blocked-action logs');
  for (const kind of ['round', 'action', 'melt', 'candle', 'safety', 'block', 'settle']) {
    assert.equal(seenKinds.has(kind), true, `missing log kind ${kind}`);
  }
});

console.log(`\n全部通过：${passed} 项语言测试`);
