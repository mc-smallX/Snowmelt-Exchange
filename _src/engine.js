/*
 * 融雪交换 · 规则引擎
 * ------------------------------------------------------------
 * 语义约定：
 *   · 一「回合」包含全体玩家各一次行动（从起始玩家开始顺时针），
 *     全部行动结束后统一执行回合末融化、蜡烛下降与结算判定。
 *   · 每位玩家在自己的行动轮次里只能做一件事；步骤 1–2 按人执行，
 *     步骤 3–5 在整轮行动结束后执行。这是初始设置中
 *     「礼物 = 玩家数 × 2 + 2」「蜡烛 8 回合」「每回合轮转起始玩家」
 *     能够成立且自洽的唯一读法。
 *   · 所有随机都可通过 options.rng 注入，便于复现与测试。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SnowSwapEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RULES = Object.freeze({
    rounds: 8,
    startCoupons: 1,
    maxSealed: 2,
    completeBonus: 1,
    damagedExtraMelt: 1,
    minPlayers: 2,
    maxPlayers: 4
  });

  const PACKAGING = Object.freeze({
    thin: Object.freeze({ key: 'thin', label: '薄纸', min: 1, max: 8, probability: 0.6 }),
    thermal: Object.freeze({ key: 'thermal', label: '保温', min: 1, max: 6, probability: 0.4 })
  });

  const STATUS_LABEL = Object.freeze({
    intact: '完整',
    opened: '拆开',
    damaged: '破损',
    sealed: '封存'
  });

  const ACTION_LABEL = Object.freeze({
    draw: '拆新',
    open: '拆开看',
    swap: '交换',
    seal: '封存'
  });

  const GIFT_NAMES = Object.freeze([
    '星愿', '雪铃', '松果', '糖杖', '姜饼',
    '驯鹿', '雪橇', '冬青', '烛光', '暖炉'
  ]);

  const DEFAULT_NAMES = Object.freeze(['红围巾', '小松树', '金铃铛', '姜饼人']);

  /* ------------------------------------------------------------
   * 小工具
   * ---------------------------------------------------------- */

  function randomInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  function shuffled(list, rng) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function cleanName(name, fallback) {
    const raw = String(name == null ? '' : name).trim();
    const safe = raw || fallback;
    return Array.from(safe).slice(0, 10).join('');
  }

  function addLog(state, kind, text, details) {
    const entry = { round: state.round, kind, text };
    if (details && details.length) entry.details = details.slice();
    state.logs.push(entry);
    return entry;
  }

  function getGift(state, giftId) {
    return state.gifts.find((gift) => gift.id === giftId) || null;
  }

  function getPlayerGifts(state, playerId) {
    return state.gifts.filter((gift) => gift.owner === playerId);
  }

  function getUnsealed(state, playerId) {
    return state.gifts.filter((gift) => gift.owner === playerId && gift.status !== 'sealed');
  }

  function getSealedCount(state, playerId) {
    return state.gifts.filter((gift) => gift.owner === playerId && gift.status === 'sealed').length;
  }

  function getOtherUnsealedCount(state, playerId) {
    return state.gifts.filter(
      (gift) => gift.owner !== null && gift.owner !== playerId && gift.status !== 'sealed'
    ).length;
  }

  function isRevealed(state, gift) {
    return Boolean(state.revealedAll) || gift.status !== 'intact';
  }

  function packLabel(gift) {
    return PACKAGING[gift.packaging].label;
  }

  /**
   * 界面上的「下回合预计融化」。
   * 按当前状态再经过一个回合末，计入包装节奏、破损额外 -1 与最低到 0。
   * 当回合的“新拆开 / 新破损”免融属于本回合特殊结算，不改变这个
   * 下一回合预期；用 freshOpen/freshBreak 标记在事件记录中说明。
   * 保温在未到节点时会显示 0；破损保温只显示额外 -1。
   */
  function previewMelt(gift) {
    if (gift.status === 'sealed') {
      return {
        amount: 0,
        potential: 0,
        packagingAmount: 0,
        damageAmount: 0,
        nextExposure: gift.exposure,
        packagingSkipped: true,
        note: '已锁定，不融化'
      };
    }
    if (gift.status === 'intact') {
      return {
        amount: 0,
        potential: 0,
        packagingAmount: 0,
        damageAmount: 0,
        nextExposure: 0,
        packagingSkipped: true,
        note: '完整礼物不融化'
      };
    }

    const nextExposure = gift.exposure + 1;
    const packagingAmount = packagingMeltAt(gift, nextExposure);
    const damageAmount = gift.status === 'damaged' ? RULES.damagedExtraMelt : 0;
    const potential = packagingAmount + damageAmount;
    return {
      amount: Math.min(gift.value, potential),
      potential,
      packagingAmount,
      damageAmount,
      nextExposure,
      packagingSkipped: false,
      note: gift.freshOpen
        ? '本回合新拆开：当回合不融化；这里是下一回合预计'
        : gift.freshBreak
          ? '本回合新破损：当回合仅额外 -1；这里是下一回合预计'
          : ''
    };
  }

  /**
   * 包装融化：按传入的暴露回合数计算。
   */
  function packagingMeltAt(gift, exposure) {
    if (gift.packaging === 'thin') return exposure >= 1 ? 1 : 0;
    return exposure > 0 && exposure % 2 === 0 ? 1 : 0;
  }

  /* ------------------------------------------------------------
   * 开局
   * ---------------------------------------------------------- */

  function createGame(options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    let playerCount = Number.isInteger(opts.playerCount) ? opts.playerCount : 4;
    playerCount = Math.max(RULES.minPlayers, Math.min(RULES.maxPlayers, playerCount));

    const names = [];
    const suppliedNames = Array.isArray(opts.names) ? opts.names : [];
    for (let i = 0; i < playerCount; i += 1) {
      names.push(cleanName(suppliedNames[i], DEFAULT_NAMES[i]));
    }

    const players = names.map((name, id) => ({
      id,
      name,
      coupons: RULES.startCoupons
    }));

    const totalGifts = playerCount * 2 + 2;
    const gifts = [];
    for (let i = 0; i < totalGifts; i += 1) {
      const packaging = rng() < PACKAGING.thin.probability ? 'thin' : 'thermal';
      const pack = PACKAGING[packaging];
      const base = randomInt(rng, pack.min, pack.max);
      gifts.push({
        id: i + 1,
        name: GIFT_NAMES[i % GIFT_NAMES.length],
        packaging,
        baseValue: base,
        value: base,
        status: 'intact',
        thefts: 0,
        exposure: 0,
        owner: null,
        freshOpen: false,
        freshBreak: false,
        sealedFrom: null
      });
    }

    let startPlayer;
    if (Number.isInteger(opts.startPlayer)) {
      startPlayer = ((opts.startPlayer % playerCount) + playerCount) % playerCount;
    } else {
      startPlayer = Math.floor(rng() * playerCount);
    }

    const state = {
      rules: RULES,
      playerCount,
      players,
      gifts,
      pile: shuffled(gifts.map((gift) => gift.id), rng),
      round: 1,
      totalRounds: RULES.rounds,
      roundsLeft: RULES.rounds,
      roundStart: startPlayer,
      actionIndex: 0,
      active: startPlayer,
      phase: 'await',
      gameOver: false,
      revealedAll: false,
      settlement: null,
      logs: []
    };

    logRoundStart(state);
    return state;
  }

  function logRoundStart(state) {
    const n = state.playerCount;
    const start = state.players[state.roundStart];
    const order = [];
    for (let i = 0; i < n; i += 1) {
      order.push(state.players[(state.roundStart + i) % n].name);
    }
    addLog(
      state,
      'round',
      `第 ${state.round} 回合开始 · 起始玩家：${start.name}`,
      [`行动顺序：${order.join(' → ')}`]
    );
  }

  /* ------------------------------------------------------------
   * 回合开始：空手保底 / 无行动保护
   * ---------------------------------------------------------- */

  function safetyTriggered(state, playerId) {
    if (state.pile.length > 0) return false;
    if (getUnsealed(state, playerId).length > 0) return false;
    const player = state.players[playerId];
    const otherTargets = getOtherUnsealedCount(state, playerId) > 0;
    return player.coupons === 0 || !otherTargets;
  }

  function legalActions(state, playerId) {
    const player = state.players[playerId];
    const sealed = getSealedCount(state, playerId);
    const own = getPlayerGifts(state, playerId);
    const otherTargets = getOtherUnsealedCount(state, playerId) > 0;

    const result = {};

    result.draw = state.pile.length > 0
      ? { ok: true, reason: '' }
      : { ok: false, reason: '礼物堆已经空了' };

    result.open = own.some((gift) => gift.status === 'intact')
      ? { ok: true, reason: '' }
      : { ok: false, reason: '没有完整的礼物可以拆开' };

    if (player.coupons === 0) {
      result.swap = { ok: false, reason: '没有交换券' };
    } else if (!otherTargets) {
      result.swap = { ok: false, reason: '其他玩家没有未封存礼物' };
    } else {
      result.swap = { ok: true, reason: '' };
    }

    if (sealed >= RULES.maxSealed) {
      result.seal = { ok: false, reason: `封存已达上限 ${RULES.maxSealed} 件` };
    } else if (!own.some((gift) => gift.status !== 'sealed')) {
      result.seal = { ok: false, reason: '没有未封存的礼物可以封存' };
    } else {
      result.seal = { ok: true, reason: '' };
    }

    return result;
  }

  function hasAnyLegalAction(state, playerId) {
    const actions = legalActions(state, playerId);
    return Object.keys(actions).some((key) => actions[key].ok);
  }

  /**
   * 每位玩家行动轮次开始时调用。
   * 顺序：先查空手保底（发券），再查是否四种行动全都不可用（只跳过，不发券）。
   */
  function beginTurn(state) {
    if (state.gameOver) return { type: 'done' };
    const player = state.players[state.active];

    if (safetyTriggered(state, state.active)) {
      const hadNoCoupon = player.coupons === 0;
      const noTargets = getOtherUnsealedCount(state, state.active) === 0;
      player.coupons += 1;
      state.phase = 'safety';
      addLog(
        state,
        'safety',
        `${player.name} 触发空手保底：获得 1 张交换券，跳过行动。`,
        [
          '礼物堆为空',
          '自己没有未封存礼物',
          hadNoCoupon ? '此前没有交换券' : '',
          noTargets ? '其他玩家没有未封存礼物（没有可偷目标）' : ''
        ].filter(Boolean)
      );
      return { type: 'safety', playerId: state.active };
    }

    if (!hasAnyLegalAction(state, state.active)) {
      state.phase = 'blocked';
      addLog(
        state,
        'block',
        `${player.name} 没有可执行的行动，跳过本次行动（不触发空手保底）。`,
        ['四种行动都不可用：雪堆为空、封存已达上限，且没有可拆开/可交换的目标。']
      );
      return { type: 'blocked', playerId: state.active };
    }

    state.phase = 'await';
    return { type: 'action', playerId: state.active };
  }

  /* ------------------------------------------------------------
   * 行动：合法性与立即生效
   * ---------------------------------------------------------- */

  function eligibleGiftIds(state, playerId, action) {
    const actions = legalActions(state, playerId);
    if (!actions[action] || !actions[action].ok) return [];
    const own = getPlayerGifts(state, playerId);
    switch (action) {
      case 'open':
        return own.filter((gift) => gift.status === 'intact').map((gift) => gift.id);
      case 'swap':
        return state.gifts
          .filter((gift) => gift.owner !== null && gift.owner !== playerId && gift.status !== 'sealed')
          .map((gift) => gift.id);
      case 'seal':
        return own.filter((gift) => gift.status !== 'sealed').map((gift) => gift.id);
      default:
        return [];
    }
  }

  function validateAction(state, action, giftId, playerId) {
    const pid = Number.isInteger(playerId) ? playerId : state.active;
    if (state.gameOver) return { ok: false, reason: '游戏已经结束' };
    if (state.phase !== 'await') return { ok: false, reason: '现在不能行动' };
    if (pid !== state.active) return { ok: false, reason: '还没轮到这位玩家' };
    if (!ACTION_LABEL[action]) return { ok: false, reason: '未知的行动' };

    const actions = legalActions(state, pid);
    if (!actions[action].ok) return { ok: false, reason: actions[action].reason };

    if (action === 'draw') return { ok: true, reason: '' };

    const gift = getGift(state, giftId);
    if (!gift) return { ok: false, reason: '请选择一件礼物' };

    if (action === 'open') {
      if (gift.owner !== pid) return { ok: false, reason: '只能拆开自己的礼物' };
      if (gift.status !== 'intact') return { ok: false, reason: '只能拆开完整的礼物' };
      return { ok: true, reason: '' };
    }

    if (action === 'swap') {
      if (gift.owner === pid) return { ok: false, reason: '不能偷自己的礼物' };
      if (gift.owner === null) return { ok: false, reason: '礼物还在雪堆里' };
      if (gift.status === 'sealed') return { ok: false, reason: '封存的礼物不可被偷' };
      return { ok: true, reason: '' };
    }

    if (action === 'seal') {
      if (gift.owner !== pid) return { ok: false, reason: '只能封存自己的礼物' };
      if (gift.status === 'sealed') return { ok: false, reason: '这件礼物已经封存' };
      if (getSealedCount(state, pid) >= RULES.maxSealed) return { ok: false, reason: '封存已达上限 2 件' };
      return { ok: true, reason: '' };
    }

    return { ok: false, reason: '未知的行动' };
  }

  function describeSwapDetail(gift, oldStatus, oldOwnerName, newOwnerName) {
    const lines = [];
    lines.push(`交换券：${newOwnerName} −1，${oldOwnerName} +1。`);
    if (oldStatus === 'intact' && gift.status === 'damaged') {
      lines.push(`第 ${gift.thefts} 次被偷：立即破损，价值公开为 ${gift.value}。`);
      lines.push('本回合保持暴露 0：包装不融化，仅结算破损额外 −1。');
    } else if (oldStatus === 'opened' && gift.status === 'damaged') {
      lines.push(`第 ${gift.thefts} 次被偷：立即破损，价值公开为 ${gift.value}。`);
      lines.push(`沿用暴露 ${gift.exposure} 回合；本回合正常包装融化，并额外 −1。`);
    } else if (oldStatus === 'intact') {
      lines.push(`第 ${gift.thefts} 次被偷：仍为完整，价值继续隐藏，不融化。`);
    } else if (oldStatus === 'opened') {
      lines.push(`第 ${gift.thefts} 次被偷：仍为拆开，暴露 ${gift.exposure} 回合不变。`);
    } else if (oldStatus === 'damaged') {
      lines.push(`第 ${gift.thefts} 次被偷：仍为破损；破损额外 −1 不叠加。`);
    }
    return lines;
  }

  function applyAction(state, action, giftId) {
    const check = validateAction(state, action, giftId);
    if (!check.ok) return check;

    const player = state.players[state.active];
    if (action === 'draw') {
      const id = state.pile.shift();
      const gift = getGift(state, id);
      gift.owner = player.id;
      addLog(
        state,
        'action',
        `${player.name} 拆新：从雪堆取出「${gift.name}」`,
        [`${packLabel(gift)}包装；仍是完整礼物，基础价值保密。`]
      );
      state.phase = 'acted';
      return { ok: true, action, giftId: id };
    }

    const gift = getGift(state, giftId);

    if (action === 'open') {
      gift.status = 'opened';
      gift.freshOpen = true;
      gift.freshBreak = false;
      gift.exposure = 0;
      addLog(
        state,
        'action',
        `${player.name} 拆开「${gift.name}」：基础价值 ${gift.value}`,
        [
          `${packLabel(gift)}包装。本回合暴露保持 0，不融化；下一回合末才开始计暴露。`
        ]
      );
      state.phase = 'acted';
      return { ok: true, action, giftId };
    }

    if (action === 'swap') {
      const oldOwner = state.players[gift.owner];
      const oldStatus = gift.status;
      player.coupons -= 1;
      oldOwner.coupons += 1;
      gift.owner = player.id;
      gift.thefts += 1;

      if (gift.thefts >= 2 && (oldStatus === 'intact' || oldStatus === 'opened')) {
        gift.status = 'damaged';
        if (oldStatus === 'intact') {
          gift.freshBreak = true;
          gift.freshOpen = false;
        } else {
          // 拆开转破损不享受“保持 0”例外，即使它刚在本回合被拆开。
          gift.freshOpen = false;
          gift.freshBreak = false;
        }
      }

      addLog(
        state,
        'action',
        `${player.name} 用 1 张交换券换走 ${oldOwner.name} 的「${gift.name}」`,
        describeSwapDetail(gift, oldStatus, oldOwner.name, player.name)
      );
      state.phase = 'acted';
      return { ok: true, action, giftId };
    }

    if (action === 'seal') {
      const from = gift.status;
      gift.status = 'sealed';
      gift.sealedFrom = from;
      gift.freshOpen = false;
      gift.freshBreak = false;
      const count = getSealedCount(state, player.id);
      addLog(
        state,
        'action',
        `${player.name} 封存「${gift.name}」：锁定 ${gift.value} 分（${count}/${RULES.maxSealed}）`,
        [
          from === 'intact'
            ? '完整封存：揭示并锁定基础价值，不保留神秘 +1，不进入暴露计时。'
            : '停止融化；不可再被偷、不可交换、不可撤销。'
        ]
      );
      state.phase = 'acted';
      return { ok: true, action, giftId };
    }

    return { ok: false, reason: '未知的行动' };
  }

  /* ------------------------------------------------------------
   * 回合末：融化、蜡烛、轮转
   * ---------------------------------------------------------- */

  function meltRound(state) {
    const details = [];
    let lostTotal = 0;
    let meltedCount = 0;

    const ordered = state.gifts.slice().sort((a, b) => a.id - b.id);
    for (const gift of ordered) {
      if (gift.status === 'intact' || gift.status === 'sealed') {
        gift.freshOpen = false;
        gift.freshBreak = false;
        continue;
      }

      const ownerName = gift.owner === null ? '雪堆' : state.players[gift.owner].name;
      const freshOpen = gift.freshOpen;
      const freshBreak = gift.freshBreak;
      const skipPackaging = freshOpen || freshBreak;

      let packagingAmount = 0;
      if (!skipPackaging) {
        gift.exposure += 1;
        packagingAmount = packagingMeltAt(gift, gift.exposure);
      }

      const damageAmount = gift.status === 'damaged' ? RULES.damagedExtraMelt : 0;
      const before = gift.value;
      const potential = packagingAmount + damageAmount;
      gift.value = Math.max(0, gift.value - potential);
      const actual = before - gift.value;
      lostTotal += actual;
      if (actual > 0) meltedCount += 1;

      const label = `「${gift.name}」`;
      if (freshOpen) {
        details.push(
          `${ownerName}${label}：本回合新拆开，暴露保持 0，不融化。`
        );
      } else if (freshBreak) {
        const drain = Math.min(before, damageAmount);
        details.push(
          `${ownerName}${label}：本回合新破损，包装不融化，仅破损额外 −${drain}；暴露保持 ${gift.exposure}，现值 ${gift.value}。`
        );
      } else {
        const parts = [];
        if (packagingAmount > 0) parts.push(`${packLabel(gift)} −${packagingAmount}`);
        if (damageAmount > 0) parts.push('破损额外 −1');
        if (parts.length === 0) {
          const noMeltNote = gift.packaging === 'thermal'
            ? `保温未到节点（暴露 ${gift.exposure}）`
            : '本回合无融化';
          details.push(`${ownerName}${label}：${noMeltNote}，现值 ${gift.value}。`);
        } else if (potential > actual && before === 0) {
          details.push(`${ownerName}${label}：${parts.join(' + ')}，已融尽，最低保持 0。`);
        } else {
          details.push(
            `${ownerName}${label}：${parts.join(' + ')}（暴露 ${gift.exposure}），现值 ${gift.value}。`
          );
        }
      }

      gift.freshOpen = false;
      gift.freshBreak = false;
    }

    if (details.length > 0) {
      addLog(
        state,
        'melt',
        meltedCount > 0
          ? `回合末融化：共下降 ${lostTotal} 点`
          : '回合末融化：本轮没有分数下降',
        details
      );
    }

    return { lostTotal, meltedCount, details };
  }

  function computeScore(state, playerId) {
    const gifts = getPlayerGifts(state, playerId);
    let sealedValue = 0;
    let handValue = 0;
    let mystery = 0;
    let intactCount = 0;
    let sealedCount = 0;
    const rows = [];

    for (const gift of gifts.slice().sort((a, b) => a.id - b.id)) {
      let contribution = 0;
      let bonus = 0;
      let kind = '';
      if (gift.status === 'sealed') {
        contribution = gift.value;
        sealedValue += contribution;
        sealedCount += 1;
        kind = gift.sealedFrom === 'intact' ? '完整封存' : '封存';
      } else {
        contribution = gift.value;
        handValue += contribution;
        if (gift.status === 'intact') {
          bonus = RULES.completeBonus;
          mystery += bonus;
          intactCount += 1;
          kind = '完整未封存';
        } else if (gift.status === 'opened') {
          kind = '拆开';
        } else if (gift.status === 'damaged') {
          kind = '破损';
        }
      }
      rows.push({
        id: gift.id,
        name: gift.name,
        packaging: gift.packaging,
        status: gift.status,
        sealedFrom: gift.sealedFrom,
        baseValue: gift.baseValue,
        value: gift.value,
        contribution: contribution + bonus,
        valueContribution: contribution,
        bonus,
        kind,
        thefts: gift.thefts,
        exposure: gift.exposure
      });
    }

    return {
      playerId,
      name: state.players[playerId].name,
      sealedValue,
      handValue,
      mystery,
      total: sealedValue + handValue + mystery,
      intactCount,
      sealedCount,
      gifts: rows
    };
  }

  function settleGame(state, rng) {
    const random = typeof rng === 'function' ? rng : Math.random;
    state.revealedAll = true;

    const scores = state.players.map((player) => computeScore(state, player.id));
    scores.sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.intactCount !== a.intactCount) return b.intactCount - a.intactCount;
      if (b.sealedCount !== a.sealedCount) return b.sealedCount - a.sealedCount;
      return a.playerId - b.playerId;
    });

    // 三项仍完全相同则随机定胜者；随机后保留连续性，避免 sort 回调不稳定。
    let index = 0;
    while (index < scores.length) {
      let end = index + 1;
      while (
        end < scores.length &&
        scores[end].total === scores[index].total &&
        scores[end].intactCount === scores[index].intactCount &&
        scores[end].sealedCount === scores[index].sealedCount
      ) {
        end += 1;
      }
      if (end - index > 1) {
        const group = scores.slice(index, end);
        const order = shuffled(group.map((_, i) => i), random);
        const scrambled = order.map((i) => group[i]);
        scrambled.forEach((score, offset) => {
          score.tiebreak = 'random';
          score.rank = index + offset + 1;
          scores[index + offset] = score;
        });
      }
      index = end;
    }

    // 正常排序下的名次与判定依据。
    scores.forEach((score, i) => {
      score.rank = i + 1;
      if (score.tiebreak !== 'random') score.tiebreak = 'criteria';
    });

    const winner = scores[0];
    const runnerUp = scores[1] || null;
    let decidingRule = 'score';
    let decidingText = '总分最高';
    if (runnerUp && winner.total === runnerUp.total) {
      if (winner.intactCount > runnerUp.intactCount) {
        decidingRule = 'intact';
        decidingText = '同分，完整未封存礼物更多';
      } else if (winner.sealedCount > runnerUp.sealedCount) {
        decidingRule = 'sealed';
        decidingText = '同分，封存件数更多';
      } else {
        decidingRule = 'random';
        decidingText = '三项完全相同，随机定胜者';
      }
    }

    state.phase = 'done';
    state.gameOver = true;
    state.settlement = {
      winnerId: winner.playerId,
      winnerName: winner.name,
      decidingRule,
      decidingText,
      rankings: scores,
      computedAtRound: state.round
    };

    addLog(
      state,
      'settle',
      `蜡烛燃尽，立即结算 · 胜者：${winner.name}（${winner.total} 分）`,
      [decidingText, '交换券不计分。']
    );

    return state.settlement;
  }

  /**
   * 结束当前玩家的行动轮次。
   *  - 若还有下一位玩家：轮到下一位，并执行其回合开始检查。
   *  - 若全轮行动结束：先融化，再令蜡烛 −1；不为 0 则轮转起始玩家、进入下一回合；
   *    为 0 则立即结算，不再额外融化。
   */
  function advanceTurn(state, options) {
    const opts = options || {};
    if (state.gameOver) return { settled: true, roundEnded: false };

    const n = state.playerCount;
    let roundEnded = false;
    let melt = null;

    state.actionIndex += 1;

    if (state.actionIndex >= n) {
      roundEnded = true;

      state.phase = 'resolving';
      melt = meltRound(state);
      state.roundsLeft -= 1;

      if (state.roundsLeft <= 0) {
        state.roundsLeft = 0;
        addLog(state, 'candle', '蜡烛燃尽：剩余 0 回合，立即结算。');
        settleGame(state, opts.rng);
        return { settled: true, roundEnded: true, melt };
      }

      addLog(
        state,
        'candle',
        `蜡烛燃去一截：剩余 ${state.roundsLeft} 回合。`
      );

      state.round += 1;
      state.roundStart = (state.roundStart + 1) % n;
      state.actionIndex = 0;
      state.active = state.roundStart;
      logRoundStart(state);
    } else {
      state.active = (state.roundStart + state.actionIndex) % n;
    }

    beginTurn(state);
    return {
      settled: false,
      roundEnded,
      melt,
      active: state.active,
      trigger: state.phase
    };
  }

  /* ------------------------------------------------------------
   * 导出
   * ---------------------------------------------------------- */

  return {
    RULES,
    PACKAGING,
    STATUS_LABEL,
    ACTION_LABEL,
    GIFT_NAMES,
    DEFAULT_NAMES,
    createGame,
    beginTurn,
    applyAction,
    validateAction,
    advanceTurn,
    legalActions,
    eligibleGiftIds,
    safetyTriggered,
    getPlayerGifts,
    getUnsealed,
    getSealedCount,
    getOtherUnsealedCount,
    getGift,
    isRevealed,
    previewMelt,
    packagingMeltAt,
    computeScore,
    settleGame,
    addLog,
    _internals: {
      randomInt,
      shuffled,
      cleanName,
      describeSwapDetail
    }
  };
});
