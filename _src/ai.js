/*
 * 融雪交换 · 雪灵 AI
 * ------------------------------------------------------------
 * 雪灵和人类一样只能看到公开信息：完整礼物的基础价值不会参与判断。
 * 默认「温柔」策略会：
 *   · 给未公开价值取包装区间的中位数，不偷看真实底价；
 *   · 对偷人类的行动加一点“圣诞精神”折扣；
 *   · 偶尔走一步闲棋，让人类有更多可趁之机。
 * 所有随机都可通过 rng 注入，方便复现与测试。
 */
(function (root, factory) {
  const engine = root.SnowSwapEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const api = factory(engine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SnowSwapAI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';

  const PACK_MID = Object.freeze({ thin: 4.5, thermal: 3.5 });
  const ACTION_ORDER = ['draw', 'open', 'swap', 'seal'];

  const PRESETS = Object.freeze({
    // 默认：会玩，但会失手，也不爱专门欺负人类。
    gentle: Object.freeze({
      name: '温柔',
      noise: 1.9,
      humanTargetPenalty: 3.2,
      wildChance: 0.14,
      couponCost: 0.55,
      drawUtility: 4.6,
      sealBase: 1.0,
      intactSealUtility: 0.35,
      openUtility: -0.8
    }),
    // 调试 / 自测用，不暴露在界面里。
    sharp: Object.freeze({
      name: '机灵',
      noise: 0.4,
      humanTargetPenalty: 0,
      wildChance: 0,
      couponCost: 0.3,
      drawUtility: 4.7,
      sealBase: 1.0,
      intactSealUtility: 0.2,
      openUtility: -0.9
    })
  });

  function expectedBase(gift) {
    return PACK_MID[gift.packaging] || 3.5;
  }

  /**
   * 从当前时点起，如果这件礼物一直留在手里、不封存也不被偷，
   * 过完剩下的回合末后大致还剩多少分。
   *
   * 只使用公开可见的信息；完整礼物用包装中位数估算，绝不用真实 baseValue。
   */
  function heldValue(state, giftState) {
    const s = giftState;
    if (s.status === 'intact') return s.value + 0.7; // 未封存神秘加成，按一点点被偷风险打折
    if (s.status === 'sealed') return s.value;

    let value = s.value;
    let exposure = s.exposure;
    let freshOpen = Boolean(s.freshOpen);
    let freshBreak = Boolean(s.freshBreak);
    const rounds = Math.max(0, state.roundsLeft);

    for (let step = 0; step < rounds; step += 1) {
      if (s.status !== 'opened' && s.status !== 'damaged') break;
      const skip = freshOpen || freshBreak;
      let packaging = 0;
      if (!skip) {
        exposure += 1;
        if (s.packaging === 'thin') packaging = exposure >= 1 ? 1 : 0;
        else packaging = exposure > 0 && exposure % 2 === 0 ? 1 : 0;
      }
      const extra = s.status === 'damaged' ? 1 : 0;
      value = Math.max(0, value - packaging - extra);
      freshOpen = false;
      freshBreak = false;
    }
    return value;
  }

  function ownGiftValueIfKept(state, gift) {
    return heldValue(state, {
      status: gift.status,
      packaging: gift.packaging,
      value: gift.status === 'intact' ? expectedBase(gift) : gift.value,
      exposure: gift.exposure,
      freshOpen: gift.freshOpen,
      freshBreak: gift.freshBreak
    });
  }

  function targetAfterSteal(gift) {
    const next = {
      status: gift.status,
      packaging: gift.packaging,
      value: gift.status === 'intact' ? expectedBase(gift) : gift.value,
      exposure: gift.exposure,
      freshOpen: Boolean(gift.freshOpen),
      freshBreak: Boolean(gift.freshBreak),
      thefts: gift.thefts + 1
    };
    if (next.thefts >= 2 && (gift.status === 'intact' || gift.status === 'opened')) {
      next.status = 'damaged';
      if (gift.status === 'intact') {
        next.exposure = 0;
        next.freshOpen = false;
        next.freshBreak = true;
      } else {
        // 拆开转破损：沿用暴露，回合末正常 +1、包装融化并额外 −1。
        next.freshOpen = false;
        next.freshBreak = false;
      }
    }
    return next;
  }

  /**
   * 列出所有候选行动及其分数，供策略、模拟与测试检查。
   * 返回值不会修改 state。
   */
  function candidates(state, options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const preset = PRESETS[opts.preset] || PRESETS.gentle;
    const humanId = Number.isInteger(opts.humanId) ? opts.humanId : -1;
    const pid = state.active;
    const legal = E.legalActions(state, pid);
    const list = [];

    for (const action of ACTION_ORDER) {
      if (!legal[action] || !legal[action].ok) continue;

      if (action === 'draw') {
        const score = preset.drawUtility * (0.55 + rng() * 0.9);
        list.push({ action, giftId: null, score, label: 'draw' });
        continue;
      }

      const ids = E.eligibleGiftIds(state, pid, action);
      for (const id of ids) {
        const gift = state.gifts.find((g) => g.id === id);
        if (!gift) continue;

        let score = 0;
        if (action === 'open') {
          score = preset.openUtility + (gift.packaging === 'thermal' ? 0.1 : 0) + rng() * 0.25;
        } else if (action === 'seal') {
          if (gift.status === 'intact') {
            score = preset.intactSealUtility + rng() * 0.25;
            if (state.roundsLeft <= 2) score += 0.35;
          } else {
            const kept = ownGiftValueIfKept(state, gift);
            const avoided = Math.max(0, gift.value - kept);
            score = preset.sealBase + avoided + Math.min(gift.value, 5) * 0.16 + (gift.status === 'damaged' ? 0.65 : 0) + rng() * 0.35;
          }
        } else if (action === 'swap') {
          const next = targetAfterSteal(gift);
          const estimate = heldValue(state, next);
          const owner = gift.owner;
          score = estimate - preset.couponCost + rng() * 0.45;
          if (owner === humanId) score -= preset.humanTargetPenalty;
          // 被偷两次即将破损的礼物，拿过来还要承受破损融化；上面的状态迁移已估算。
        }

        // 通用噪声：让雪灵偶尔选错目标、也会错失高分礼物。
        score += (rng() - 0.5) * preset.noise;
        list.push({ action, giftId: id, score, label: action });
      }
    }

    return { list, legal, preset, humanId, playerId: pid };
  }

  function randomChoice(list, rng) {
    return list[Math.floor(rng() * list.length)];
  }

  /**
   * 选择行动。返回 {action, giftId}；没有合法行动时返回 null。
   */
  function chooseMove(state, options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const built = candidates(state, { ...opts, rng });
    const { list, preset } = built;
    if (!list.length) return null;

    const legalActions = Array.from(new Set(list.map((c) => c.action)));
    const isAi = opts.role !== 'human';

    if (isAi && rng() < preset.wildChance) {
      const action = legalActions[Math.floor(rng() * legalActions.length)];
      const targets = list.filter((c) => c.action === action);
      const chosen = targets[Math.floor(rng() * targets.length)];
      return { action: chosen.action, giftId: chosen.giftId };
    }

    list.sort((a, b) => b.score - a.score);
    const chosen = list[0];
    return { action: chosen.action, giftId: chosen.giftId };
  }

  /**
   * 给测试与模拟器使用：直接用同一策略操作一局。
   * humanStrategy 指把某个座位当作“人类”时不加人类目标折扣、不随机失手。
   */
  function chooseAsHuman(state, options) {
    return chooseMove(state, { ...options, role: 'human', preset: 'sharp' });
  }

  function publicMidBase(gift) {
    return expectedBase(gift);
  }

  return {
    PRESETS,
    chooseMove,
    chooseAsHuman,
    candidates,
    heldValue,
    targetAfterSteal,
    expectedBase,
    publicMidBase
  };
});
