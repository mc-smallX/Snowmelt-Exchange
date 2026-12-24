'use strict';

const assert = require('node:assert/strict');
const Engine = require('./engine.js');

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
  return function () {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeGift(id, owner, overrides) {
  const o = overrides || {};
  return {
    id,
    name: Engine.GIFT_NAMES[(id - 1) % Engine.GIFT_NAMES.length],
    packaging: o.packaging || 'thin',
    baseValue: o.baseValue == null ? 5 : o.baseValue,
    value: o.value == null ? (o.baseValue == null ? 5 : o.baseValue) : o.value,
    status: o.status || 'intact',
    thefts: o.thefts || 0,
    exposure: o.exposure || 0,
    owner,
    freshOpen: Boolean(o.freshOpen),
    freshBreak: Boolean(o.freshBreak),
    sealedFrom: o.sealedFrom || null
  };
}

function makeState(options) {
  const o = options || {};
  const n = o.playerCount || 2;
  const names = o.names || ['阿雪', '小炉', '松果', '铃铛'];
  const state = {
    rules: Engine.RULES,
    playerCount: n,
    players: Array.from({ length: n }, (_, id) => ({
      id,
      name: names[id],
      coupons: o.coupons ? o.coupons[id] : 1
    })),
    gifts: o.gifts || [],
    pile: o.pile || [],
    round: o.round || 1,
    totalRounds: 8,
    roundsLeft: o.roundsLeft == null ? 8 : o.roundsLeft,
    roundStart: o.roundStart || 0,
    actionIndex: o.actionIndex || 0,
    active: o.active || 0,
    phase: 'await',
    gameOver: false,
    revealedAll: false,
    settlement: null,
    logs: []
  };
  state.active = (state.roundStart + state.actionIndex) % state.playerCount;
  return state;
}

function setTurn(state, playerId, opts) {
  const o = opts || {};
  state.active = playerId;
  state.actionIndex = o.actionIndex == null ? playerId : o.actionIndex;
  state.phase = 'await';
  state.gameOver = false;
  return state;
}

function endRound(state, rng) {
  state.phase = 'acted';
  state.actionIndex = state.playerCount - 1;
  state.active = (state.roundStart + state.actionIndex) % state.playerCount;
  return Engine.advanceTurn(state, { rng: rng || seededRng(7) });
}

/* ------------------------------------------------------------------ */

test('初始设置：默认 4 人、10 件礼物、8 回合、每人 1 券', () => {
  const state = Engine.createGame({ rng: seededRng(1) });
  assert.equal(state.playerCount, 4);
  assert.equal(state.gifts.length, 10);
  assert.equal(state.pile.length, 10);
  assert.equal(state.roundsLeft, 8);
  assert.deepEqual(state.players.map((p) => p.coupons), [1, 1, 1, 1]);
  assert.ok(state.gifts.every((g) => g.status === 'intact' && g.owner === null));
  assert.ok(state.gifts.every((g) => g.thefts === 0 && g.exposure === 0));
  assert.ok(state.gifts.every((g) => g.baseValue >= 1 && g.baseValue <= 8));
  assert.ok(state.roundStart >= 0 && state.roundStart < 4);
  assert.equal(state.active, state.roundStart);
});

test('2–4 人时礼物数遵循 玩家数 × 2 + 2，包装与基础价值范围正确', () => {
  const rng = seededRng(42);
  for (const n of [2, 3, 4]) {
    const state = Engine.createGame({ playerCount: n, rng });
    assert.equal(state.gifts.length, n * 2 + 2);
    for (const gift of state.gifts) {
      if (gift.packaging === 'thin') assert.ok(gift.baseValue >= 1 && gift.baseValue <= 8);
      else assert.ok(gift.baseValue >= 1 && gift.baseValue <= 6);
    }
  }
});

test('完整礼物与封存礼物不融化；完整未封存结算 +1', () => {
  const state = makeState({
    gifts: [
      makeGift(1, 0, { baseValue: 4, status: 'intact' }),
      makeGift(2, 0, { baseValue: 5, status: 'sealed', sealedFrom: 'intact' }),
      makeGift(3, 1, { baseValue: 3, status: 'opened', value: 3, exposure: 3 })
    ]
  });
  const score = Engine.computeScore(state, 0);
  assert.equal(score.handValue, 4);
  assert.equal(score.sealedValue, 5);
  assert.equal(score.mystery, 1);
  assert.equal(score.total, 10);
  assert.equal(score.intactCount, 1);
  assert.equal(score.sealedCount, 1);
});

test('拆开看：公开基础价值、暴露 0、当回合末不融化', () => {
  const gift = makeGift(1, 0, { baseValue: 6 });
  const state = makeState({ gifts: [gift], coupons: [1, 1] });
  setTurn(state, 0);
  const res = Engine.applyAction(state, 'open', 1);
  assert.equal(res.ok, true);
  assert.equal(gift.status, 'opened');
  assert.equal(gift.value, 6);
  assert.equal(gift.freshOpen, true);
  assert.equal(gift.exposure, 0);
  assert.equal(state.phase, 'acted');
  assert.ok(state.logs.some((l) => l.text.includes('基础价值 6')));
  endRound(state);
  assert.equal(gift.exposure, 0);
  assert.equal(gift.value, 6);
  assert.equal(gift.freshOpen, false);
});

test('下一回合末：薄纸暴露 1 融化 1；保温每满 2 回合融化 1', () => {
  const thin = makeGift(1, 0, {
    status: 'opened', baseValue: 6, value: 6, exposure: 0, packaging: 'thin'
  });
  const thermal = makeGift(2, 0, {
    status: 'opened', baseValue: 6, value: 6, exposure: 0, packaging: 'thermal'
  });
  const state = makeState({ gifts: [thin, thermal] });
  endRound(state);
  assert.equal(thin.exposure, 1);
  assert.equal(thin.value, 5);
  assert.equal(thermal.exposure, 1);
  assert.equal(thermal.value, 6);
  endRound(state);
  assert.equal(thin.exposure, 2);
  assert.equal(thin.value, 4);
  assert.equal(thermal.exposure, 2);
  assert.equal(thermal.value, 5);
  endRound(state);
  assert.equal(thermal.exposure, 3);
  assert.equal(thermal.value, 5);
  endRound(state);
  assert.equal(thermal.exposure, 4);
  assert.equal(thermal.value, 4);
});

test('破损额外每回合 -1；薄纸破损 -2；保温破损按节奏 -1 或 -2', () => {
  const thinBroken = makeGift(1, 0, {
    status: 'damaged', baseValue: 7, value: 7, exposure: 0, packaging: 'thin'
  });
  const thermalBroken = makeGift(2, 0, {
    status: 'damaged', baseValue: 7, value: 7, exposure: 0, packaging: 'thermal'
  });
  const state = makeState({ gifts: [thinBroken, thermalBroken] });
  endRound(state);
  assert.equal(thinBroken.exposure, 1);
  assert.equal(thinBroken.value, 5);
  assert.equal(thermalBroken.exposure, 1);
  assert.equal(thermalBroken.value, 6);
  endRound(state);
  assert.equal(thinBroken.exposure, 2);
  assert.equal(thinBroken.value, 3);
  assert.equal(thermalBroken.exposure, 2);
  assert.equal(thermalBroken.value, 4);
});

test('最低降到 0，不出现负分', () => {
  const gift = makeGift(1, 0, {
    status: 'damaged', baseValue: 1, value: 1, exposure: 0, packaging: 'thin'
  });
  const state = makeState({ gifts: [gift] });
  endRound(state);
  assert.equal(gift.value, 0);
  const beforeLogs = state.logs.length;
  endRound(state);
  assert.equal(gift.value, 0);
  assert.ok(state.logs.length >= beforeLogs);
});

test('完整礼物第一次被偷仍完整；第二次被偷立即破损（完整转破损）', () => {
  const gift = makeGift(1, 1, { baseValue: 5, status: 'intact' });
  const state = makeState({
    gifts: [gift],
    coupons: [1, 1],
    playerCount: 2
  });
  setTurn(state, 0);
  let res = Engine.applyAction(state, 'swap', 1);
  assert.equal(res.ok, true);
  assert.equal(gift.owner, 0);
  assert.equal(gift.status, 'intact');
  assert.equal(gift.thefts, 1);
  assert.equal(gift.baseValue, 5);
  assert.equal(state.players[0].coupons, 0);
  assert.equal(state.players[1].coupons, 2);
  assert.equal(Engine.isRevealed(state, gift), false);

  setTurn(state, 1);
  res = Engine.applyAction(state, 'swap', 1);
  assert.equal(res.ok, true);
  assert.equal(gift.owner, 1);
  assert.equal(gift.status, 'damaged');
  assert.equal(gift.thefts, 2);
  assert.equal(gift.exposure, 0);
  assert.equal(gift.freshBreak, true);
  assert.equal(Engine.isRevealed(state, gift), true);
  assert.equal(state.players[0].coupons, 1);
  assert.equal(state.players[1].coupons, 1);
});

test('完整转破损当回合：暴露保持 0，包装不融化，仅额外 -1', () => {
  const gift = makeGift(1, 1, { baseValue: 5, status: 'intact' });
  const state = makeState({ gifts: [gift], playerCount: 2 });
  // 第一次被偷（此前回合）
  gift.owner = 0;
  gift.thefts = 1;
  // 第二次被偷恰好发生在最后一位行动
  setTurn(state, 1, { actionIndex: 1 });
  Engine.applyAction(state, 'swap', 1);
  assert.equal(gift.status, 'damaged');
  assert.equal(gift.freshBreak, true);
  endRound(state);
  assert.equal(gift.exposure, 0);
  assert.equal(gift.value, 4);
});

test('完整转破损后的下一回合：暴露 +1，包装正常融化并额外 -1', () => {
  const gift = makeGift(1, 0, {
    status: 'damaged', baseValue: 5, value: 4, exposure: 0, freshBreak: false, packaging: 'thin'
  });
  const state = makeState({ gifts: [gift] });
  endRound(state);
  assert.equal(gift.exposure, 1);
  assert.equal(gift.value, 2);
});

test('拆开转破损当回合：不享受保持 0，沿用暴露，正常 +1 并额外 -1', () => {
  const gift = makeGift(1, 1, {
    status: 'opened', baseValue: 6, value: 6, exposure: 0
  });
  const state = makeState({ gifts: [gift], playerCount: 3 });
  // 既有的暴露回合数：先手动设为 3
  gift.exposure = 3;
  gift.owner = 0;
  gift.thefts = 1;
  // 由玩家 2（第三位）完成第二次偷，刚好是回合最后一位
  setTurn(state, 2, { actionIndex: 2 });
  Engine.applyAction(state, 'swap', 1);
  assert.equal(gift.status, 'damaged');
  assert.equal(gift.freshBreak, false);
  assert.equal(gift.freshOpen, false);
  endRound(state);
  assert.equal(gift.exposure, 4);
  assert.equal(gift.value, 4);
});

test('未拆完的礼物换手：状态与暴露回合数不清零；封存不可偷', () => {
  const gift = makeGift(1, 1, {
    status: 'opened', baseValue: 6, value: 4, exposure: 2, packaging: 'thin'
  });
  const state = makeState({ gifts: [gift] });
  gift.owner = 0;
  gift.thefts = 0;
  setTurn(state, 1);
  let check = Engine.validateAction(state, 'swap', 1);
  assert.equal(check.ok, true);
  const res = Engine.applyAction(state, 'swap', 1);
  assert.equal(res.ok, true);
  assert.equal(gift.owner, 1);
  assert.equal(gift.status, 'opened');
  assert.equal(gift.exposure, 2);
  assert.equal(gift.value, 4);

  gift.owner = 0;
  gift.status = 'sealed';
  state.players[1].coupons = 1;
  setTurn(state, 1);
  // 只有封存礼物时，对这位玩家来说就是“没有可偷目标”。
  check = Engine.validateAction(state, 'swap', 1);
  assert.equal(check.ok, false);
  assert.match(check.reason, /没有未封存礼物/);

  // 另有一件可偷礼物时，必须单独拒绝封存礼物本身。
  const openTarget = makeGift(2, 0, { status: 'opened', baseValue: 3, value: 3 });
  state.gifts.push(openTarget);
  state.players[1].coupons = 1;
  setTurn(state, 1);
  assert.equal(Engine.legalActions(state, 1).swap.ok, true);
  check = Engine.validateAction(state, 'swap', 1);
  assert.equal(check.ok, false);
  assert.match(check.reason, /封存/);
});

test('破损礼物再被偷：次数 +1、状态不变、额外融化不叠加', () => {
  const gift = makeGift(1, 1, {
    status: 'damaged', baseValue: 5, value: 2, exposure: 4, thefts: 2
  });
  const state = makeState({ gifts: [gift] });
  setTurn(state, 0);
  const res = Engine.applyAction(state, 'swap', 1);
  assert.equal(res.ok, true);
  assert.equal(gift.owner, 0);
  assert.equal(gift.status, 'damaged');
  assert.equal(gift.thefts, 3);
  assert.equal(gift.value, 2);
  assert.equal(gift.exposure, 4);
  assert.equal(gift.freshBreak, false);
});

test('交换券：交换转移 1 张；无券不能交换；不能偷自己', () => {
  const gift = makeGift(1, 0, { status: 'opened', baseValue: 4, value: 4 });
  const own = makeGift(2, 0, { status: 'intact', baseValue: 3 });
  const state = makeState({ gifts: [gift, own], coupons: [0, 0] });
  setTurn(state, 0);
  assert.equal(Engine.legalActions(state, 0).swap.ok, false);
  assert.match(Engine.validateAction(state, 'swap', 1).reason, /交换券/);
  setTurn(state, 1);
  assert.equal(Engine.legalActions(state, 1).swap.ok, false);
  state.players[1].coupons = 1;
  let res = Engine.applyAction(state, 'swap', 1);
  assert.equal(res.ok, true);
  assert.equal(state.players[1].coupons, 0);
  assert.equal(state.players[0].coupons, 1);
  res = Engine.applyAction(state, 'swap', 1); // 已无券
  assert.equal(res.ok, false);
  // 自己不能偷自己
  state.players[1].coupons = 1;
  setTurn(state, 1);
  const selfGift = makeGift(3, 1, { status: 'opened', baseValue: 2, value: 2 });
  state.gifts.push(selfGift);
  assert.match(Engine.validateAction(state, 'swap', 3).reason, /自己/);
});

test('拆开看不需要交换券；封存上限 2 且不可撤销', () => {
  const gifts = [
    makeGift(1, 0, { status: 'intact', baseValue: 4 }),
    makeGift(2, 0, { status: 'opened', baseValue: 5, value: 3, exposure: 2 }),
    makeGift(3, 0, { status: 'opened', baseValue: 2, value: 2, exposure: 1 })
  ];
  const state = makeState({ gifts, coupons: [0, 1] });
  setTurn(state, 0);
  // 自己已无券，拆开看仍不需要券。
  assert.equal(Engine.applyAction(state, 'open', 1).ok, true);
  assert.equal(state.players[0].coupons, 0);
  assert.equal(gifts[0].status, 'opened');
  setTurn(state, 0);
  const res = Engine.applyAction(state, 'seal', 1);
  assert.equal(res.ok, true);
  assert.equal(state.players[0].coupons, 0);
  assert.equal(gifts[0].status, 'sealed');
  assert.equal(gifts[0].sealedFrom, 'opened');
  assert.equal(gifts[0].value, 4);
  // 封存后不可撤销，也不可再被选为封存/拆开目标。
  assert.equal(Engine.validateAction(state, 'seal', 1).ok, false);
});

test('封存达到 2 件后不能再封存；完整封存无神秘加成', () => {
  const gifts = [
    makeGift(1, 0, { status: 'sealed', sealedFrom: 'opened', baseValue: 4, value: 4 }),
    makeGift(2, 0, { status: 'sealed', sealedFrom: 'intact', baseValue: 3, value: 3 }),
    makeGift(3, 0, { status: 'intact', baseValue: 5 })
  ];
  const state = makeState({ gifts });
  setTurn(state, 0);
  const actions = Engine.legalActions(state, 0);
  assert.equal(actions.seal.ok, false);
  assert.match(actions.seal.reason, /上限/);
  assert.equal(Engine.validateAction(state, 'seal', 3).ok, false);
  const score = Engine.computeScore(state, 0);
  assert.equal(score.total, 7 + 5 + 1);
  assert.equal(score.mystery, 1);
});

test('完整封存：揭示并锁定，不进入暴露计时，当回合末不融化', () => {
  const gift = makeGift(1, 0, { status: 'intact', baseValue: 7 });
  const state = makeState({ gifts: [gift] });
  setTurn(state, 0);
  const res = Engine.applyAction(state, 'seal', 1);
  assert.equal(res.ok, true);
  assert.equal(gift.status, 'sealed');
  assert.equal(gift.value, 7);
  assert.equal(gift.freshOpen, false);
  assert.equal(Engine.isRevealed(state, gift), true);
  endRound(state);
  assert.equal(gift.value, 7);
  assert.equal(gift.exposure, 0);
});

test('空手保底：无券且满足空堆、无未封存礼物时触发', () => {
  const state = makeState({
    playerCount: 2,
    coupons: [0, 1],
    gifts: [makeGift(1, 1, { status: 'opened', baseValue: 4, value: 4, exposure: 1 })],
    pile: []
  });
  state.active = 0;
  const result = Engine.beginTurn(state);
  assert.equal(result.type, 'safety');
  assert.equal(state.phase, 'safety');
  assert.equal(state.players[0].coupons, 1);
  assert.ok(state.logs.some((l) => l.kind === 'safety'));
});

test('空手保底：有券但其他玩家没有未封存礼物时触发（无目标）', () => {
  const state = makeState({
    playerCount: 2,
    coupons: [1, 1],
    gifts: [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'opened', value: 4 }),
      makeGift(2, 1, { status: 'sealed', sealedFrom: 'intact', value: 3 })
    ],
    pile: []
  });
  state.active = 0;
  const result = Engine.beginTurn(state);
  assert.equal(result.type, 'safety');
  assert.equal(state.players[0].coupons, 2);
});

test('空手保底不触发：礼物堆未空 / 自身有未封存 / 有券且有目标', () => {
  // 礼物堆未空
  let state = makeState({
    playerCount: 2, coupons: [0, 1], gifts: [], pile: [1]
  });
  state.active = 0;
  Engine.beginTurn(state);
  assert.equal(state.phase, 'await');

  // 自身有未封存（即使已封存 2 件、无券）
  state = makeState({
    playerCount: 2,
    coupons: [0, 1],
    gifts: [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'opened', value: 2 }),
      makeGift(2, 0, { status: 'sealed', sealedFrom: 'opened', value: 2 }),
      makeGift(3, 0, { status: 'opened', baseValue: 5, value: 5, exposure: 1 })
    ],
    pile: []
  });
  state.active = 0;
  // 该玩家没有可执行行动 → 无行动保护（不是空手保底）
  const result = Engine.beginTurn(state);
  assert.equal(result.type, 'blocked');
  assert.equal(state.phase, 'blocked');
  assert.equal(state.players[0].coupons, 0);

  // 有券、有目标 → 不触发
  state = makeState({
    playerCount: 2,
    coupons: [1, 1],
    gifts: [makeGift(1, 1, { status: 'opened', baseValue: 4, value: 4, exposure: 0 })],
    pile: []
  });
  state.active = 0;
  const result2 = Engine.beginTurn(state);
  assert.equal(result2.type, 'action');
  assert.equal(state.phase, 'await');
  assert.equal(state.players[0].coupons, 1);
});

test('空手保底后仍可正常推进到下一位；不立刻发第二次券', () => {
  const state = makeState({
    playerCount: 2,
    coupons: [0, 0],
    gifts: [],
    pile: []
  });
  state.active = 0;
  Engine.beginTurn(state);
  assert.equal(state.players[0].coupons, 1);
  state.actionIndex = 0;
  Engine.advanceTurn(state);
  assert.equal(state.phase, 'safety');
  assert.equal(state.players[1].coupons, 1);
  assert.equal(state.players[0].coupons, 1);
  assert.equal(state.actionIndex, 1);
});

test('保底发放的券下回合才可使用（跳过行动不执行交换）', () => {
  const state = makeState({ playerCount: 2, coupons: [1, 1], pile: [], gifts: [
    makeGift(1, 1, { status: 'opened', baseValue: 3, value: 3 })
  ] });
  // 无未封存、有券、有目标 → 不触发；让玩家没有可偷目标则触发但无目标
  state.gifts = [];
  state.active = 0;
  const result = Engine.beginTurn(state);
  assert.equal(result.type, 'safety');
  assert.equal(state.phase, 'safety');
  // 行动被跳过，不能立刻交换；仍可由 UI 推进
  assert.equal(Engine.applyAction(state, 'swap', 1).ok, false);
});

test('当回合新拆开 → 后续被第二次偷成破损时的规则与标记', () => {
  // 三人局：A 拆开，B 偷一次，C 偷第二次，C 恰为本回合最后一位
  const gift = makeGift(1, 0, { baseValue: 6 });
  const state = makeState({ playerCount: 3, gifts: [gift], coupons: [1, 1, 1] });
  setTurn(state, 0, { actionIndex: 0 });
  Engine.applyAction(state, 'open', 1);
  setTurn(state, 1, { actionIndex: 1 });
  Engine.applyAction(state, 'swap', 1);
  assert.equal(gift.status, 'opened');
  assert.equal(gift.thefts, 1);
  assert.equal(gift.freshOpen, true);
  setTurn(state, 2, { actionIndex: 2 });
  Engine.applyAction(state, 'swap', 1);
  assert.equal(gift.status, 'damaged');
  assert.equal(gift.thefts, 2);
  assert.equal(gift.freshOpen, false);
  assert.equal(gift.freshBreak, false);
  endRound(state);
  // 拆开转破损：沿用暴露 0 并正常 +1，薄纸 -1 + 破损 -1 = -2
  assert.equal(gift.exposure, 1);
  assert.equal(gift.value, 4);
});

test('回合末顺序：融化后蜡烛 -1；最后一回合不再额外融化；结算', () => {
  const gift = makeGift(1, 0, { status: 'opened', baseValue: 5, value: 5, exposure: 0 });
  const state = makeState({ gifts: [gift], roundsLeft: 1 });
  const result = endRound(state);
  assert.equal(result.settled, true);
  assert.equal(state.gameOver, true);
  assert.equal(state.roundsLeft, 0);
  assert.equal(gift.exposure, 1);
  assert.equal(gift.value, 4);
  assert.equal(state.settlement.rankings.length, 2);
});

test('回合轮转：一回合 4 人行动后起始玩家前进一格；8 回合后结算', () => {
  const state = Engine.createGame({ playerCount: 4, startPlayer: 1, rng: seededRng(3) });
  Engine.beginTurn(state);
  let actions = 0;
  while (!state.gameOver) {
    if (state.phase === 'await') {
      const acts = Engine.legalActions(state, state.active);
      const choice = ['draw', 'open', 'seal', 'swap'].find((a) => acts[a].ok);
      const target = ['open', 'seal', 'swap'].includes(choice)
        ? Engine.eligibleGiftIds(state, state.active, choice)[0]
        : undefined;
      const res = Engine.applyAction(state, choice, target);
      assert.equal(res.ok, true);
      actions += 1;
    }
    const prevRoundStart = state.roundStart;
    const prevLeft = state.roundsLeft;
    const beforeRound = state.round;
    const out = Engine.advanceTurn(state, { rng: seededRng(11 + actions) });
    if (beforeRound !== state.round) {
      assert.equal(state.roundStart, (prevRoundStart + 1) % 4);
      assert.equal(state.roundsLeft, prevLeft - 1);
      assert.equal(state.actionIndex, 0);
    }
    assert.ok(actions <= 32, 'should never take more than 8×4 actions');
  }
  assert.equal(actions, 32);
  assert.equal(state.round, 8);
  assert.equal(state.roundsLeft, 0);
  assert.equal(state.settlement.rankings.length, 4);
});

test('无行动保护：封存已满且只剩已拆开礼物、无券/无目标时只跳过不发券', () => {
  const state = makeState({
    playerCount: 2,
    coupons: [0, 0],
    pile: [],
    gifts: [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'opened', value: 3 }),
      makeGift(2, 0, { status: 'sealed', sealedFrom: 'opened', value: 2 }),
      makeGift(3, 0, { status: 'opened', baseValue: 5, value: 4, exposure: 4 }),
      makeGift(4, 1, { status: 'sealed', sealedFrom: 'opened', value: 2 })
    ]
  });
  state.active = 0;
  const result = Engine.beginTurn(state);
  assert.equal(result.type, 'blocked');
  assert.equal(state.players[0].coupons, 0);
});

test('同样的无行动场景，若有一张券但没有目标，仍只跳过且不发券', () => {
  const state = makeState({
    playerCount: 2,
    coupons: [1, 0],
    pile: [],
    gifts: [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'opened', value: 3 }),
      makeGift(2, 0, { status: 'sealed', sealedFrom: 'opened', value: 2 }),
      makeGift(3, 0, { status: 'opened', baseValue: 5, value: 4, exposure: 4 })
    ]
  });
  state.active = 0;
  const result = Engine.beginTurn(state);
  assert.equal(result.type, 'blocked');
  assert.equal(state.players[0].coupons, 1);
});

test('预览融化：完整/封存/X，暴露与保温节奏', () => {
  const intact = makeGift(1, 0, { status: 'intact', packaging: 'thin' });
  const sealed = makeGift(2, 0, { status: 'sealed', sealedFrom: 'opened', value: 3 });
  const thin0 = makeGift(3, 0, { status: 'opened', exposure: 0, packaging: 'thin' });
  const thin1Fresh = makeGift(4, 0, { status: 'opened', exposure: 0, packaging: 'thin', freshOpen: true });
  const thermal0 = makeGift(5, 0, { status: 'opened', exposure: 0, packaging: 'thermal' });
  const thermal1 = makeGift(6, 0, { status: 'opened', exposure: 1, packaging: 'thermal' });
  const thermalBroken0 = makeGift(7, 0, { status: 'damaged', exposure: 0, packaging: 'thermal' });
  const brokenFresh = makeGift(8, 0, { status: 'damaged', exposure: 0, packaging: 'thin', freshBreak: true });
  const zero = makeGift(9, 0, { status: 'damaged', value: 0, exposure: 0, packaging: 'thin' });

  assert.equal(Engine.previewMelt(intact).amount, 0);
  assert.equal(Engine.previewMelt(sealed).note, '已锁定，不融化');
  assert.equal(Engine.previewMelt(thin0).amount, 1);
  // 新拆开当回合不融化，但界面显示的是下一回合预期。
  assert.equal(Engine.previewMelt(thin1Fresh).amount, 1);
  assert.equal(Engine.previewMelt(thermal0).amount, 0);
  assert.equal(Engine.previewMelt(thermal1).amount, 1);
  assert.equal(Engine.previewMelt(thermalBroken0).amount, 1);
  // 完整转破损当回合只额外 -1；薄纸的下一回合预期为 -2。
  assert.equal(Engine.previewMelt(brokenFresh).amount, 2);
  assert.equal(Engine.previewMelt(zero).amount, 0);
});

test('结算：封存价值 + 手中未封存现值 + 完整神秘 +1；券不计分', () => {
  const state = makeState({
    playerCount: 2,
    players: null,
    gifts: [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'opened', value: 4 }),
      makeGift(2, 0, { status: 'opened', value: 2, exposure: 2 }),
      makeGift(3, 0, { status: 'intact', baseValue: 3 }),
      makeGift(4, 1, { status: 'sealed', sealedFrom: 'intact', value: 5 }),
      makeGift(5, 1, { status: 'intact', baseValue: 1 })
    ]
  });
  state.players[0].coupons = 99;
  state.players[1].coupons = 0;
  Engine.settleGame(state, () => 0.1);
  const r0 = state.settlement.rankings.find((r) => r.playerId === 0);
  const r1 = state.settlement.rankings.find((r) => r.playerId === 1);
  assert.equal(r0.total, 4 + 2 + 3 + 1);
  assert.equal(r0.mystery, 1);
  assert.equal(r1.total, 5 + 1 + 1);
  assert.equal(state.settlement.winnerId, 0);
  assert.equal(r0.rank, 1);
  assert.equal(state.revealedAll, true);
});

test('平局依次比较：完整未封存数量 → 封存件数 → 随机', () => {
  function build(gifts0, gifts1) {
    const state = makeState({
      playerCount: 2,
      gifts: [...gifts0, ...gifts1]
    });
    Engine.settleGame(state, () => 0.1);
    return state;
  }
  // 同分，A 完整未封存更多
  let state = build(
    [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'intact', value: 4 }),
      makeGift(2, 0, { status: 'intact', baseValue: 1 })
    ],
    [makeGift(3, 1, { status: 'sealed', sealedFrom: 'intact', value: 6 })]
  );
  let a = state.settlement.rankings.find((r) => r.playerId === 0);
  let b = state.settlement.rankings.find((r) => r.playerId === 1);
  assert.equal(a.total, 6);
  assert.equal(b.total, 6);
  assert.ok(a.intactCount > b.intactCount);
  assert.equal(state.settlement.winnerId, 0);
  assert.equal(state.settlement.decidingRule, 'intact');

  // 同分且完整未封存数量相同（均为 0），A 封存更多
  state = build(
    [
      makeGift(1, 0, { status: 'sealed', sealedFrom: 'intact', value: 3 }),
      makeGift(2, 0, { status: 'sealed', sealedFrom: 'intact', value: 2 })
    ],
    [makeGift(3, 1, { status: 'opened', baseValue: 5, value: 5 })]
  );
  a = state.settlement.rankings.find((r) => r.playerId === 0);
  b = state.settlement.rankings.find((r) => r.playerId === 1);
  assert.equal(a.total, b.total);
  assert.equal(a.intactCount, b.intactCount);
  assert.ok(a.sealedCount > b.sealedCount);
  assert.equal(state.settlement.winnerId, 0);
  assert.equal(state.settlement.decidingRule, 'sealed');

  // 三项全同，随机定胜者
  state = build(
    [makeGift(1, 0, { status: 'sealed', sealedFrom: 'intact', value: 2 })],
    [makeGift(2, 1, { status: 'sealed', sealedFrom: 'intact', value: 2 })]
  );
  assert.equal(state.settlement.decidingRule, 'random');
  assert.ok([0, 1].includes(state.settlement.winnerId));
  assert.ok(state.settlement.rankings.every((r) => r.tiebreak === 'random'));
});

test('保底日志、交换日志都写在当前回合，且不泄露完整礼物的隐藏价值', () => {
  const state = Engine.createGame({ playerCount: 2, startPlayer: 0, rng: seededRng(5) });
  Engine.beginTurn(state);
  Engine.applyAction(state, 'draw');
  Engine.advanceTurn(state, { rng: () => 0.3 });
  assert.ok(state.logs.every((l) => typeof l.text === 'string'));
  // 拆新日志只有包装，不写基础价值
  const drawLog = state.logs.find((l) => l.text.includes('拆新'));
  assert.ok(drawLog);
  assert.ok(!/价值\s*\d/.test(drawLog.text));
});

test('随机压力测试：100 局随机合法行动，状态不崩、回合数/分数合法', () => {
  for (let seed = 1; seed <= 100; seed += 1) {
    const rng = seededRng(seed * 97 + 3);
    const state = Engine.createGame({ playerCount: 2 + (seed % 3), rng });
    Engine.beginTurn(state);
    let guard = 0;
    while (!state.gameOver) {
      guard += 1;
      assert.ok(guard < 500, 'no infinite loop');
      if (state.phase === 'await') {
        const acts = Engine.legalActions(state, state.active);
        const options = ['draw', 'open', 'swap', 'seal'].filter((a) => acts[a].ok);
        assert.ok(options.length > 0);
        const action = options[Math.floor(rng() * options.length)];
        let giftId;
        if (action !== 'draw') {
          const ids = Engine.eligibleGiftIds(state, state.active, action);
          assert.ok(ids.length > 0);
          giftId = ids[Math.floor(rng() * ids.length)];
        }
        const res = Engine.applyAction(state, action, giftId);
        assert.equal(res.ok, true, res.reason);
      }
      Engine.advanceTurn(state, { rng });
      for (const p of state.players) assert.ok(p.coupons >= 0);
      for (const g of state.gifts) {
        assert.ok(g.value >= 0);
        assert.ok(g.thefts >= 0 && g.exposure >= 0);
      }
    }
    assert.equal(state.roundsLeft, 0);
    assert.equal(state.round, 8);
    assert.equal(state.settlement.rankings.length, state.playerCount);
    assert.equal(state.revealedAll, true);
    const totals = state.settlement.rankings.map((r) => r.total);
    assert.equal(totals.filter((t) => t > 0).length > 0, true);
  }
});

console.log(`\n全部通过：${passed} 项测试`);
