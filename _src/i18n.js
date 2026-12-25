/*
 * 融雪交换 · 中英双语资源与显示翻译
 * ------------------------------------------------------------
 * 规则引擎仍然输出结构稳定的中文事件记录；这里负责把它们
 * 翻译成英文用于界面显示。英文模式不会改变任何规则或随机性。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SnowSwapI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LANG_KEY = 'rongxue-lang-v1';
  const SUPPORTED = ['zh', 'en'];

  const DEFAULT_NAMES = {
    zh: ['红围巾', '小松树', '金铃铛', '姜饼人'],
    en: ['Red Scarf', 'Spruce', 'Jingle', 'Cookie']
  };

  const GIFT_NAME_EN = {
    '星愿': 'Star Wish',
    '雪铃': 'Snow Bell',
    '松果': 'Pinecone',
    '糖杖': 'Candy Cane',
    '姜饼': 'Gingerbread',
    '驯鹿': 'Reindeer',
    '雪橇': 'Sleigh',
    '冬青': 'Holly',
    '烛光': 'Candlelight',
    '暖炉': 'Hearth'
  };

  const REASON_EN = {
    '礼物堆已经空了': 'The gift pile is empty.',
    '没有完整的礼物可以拆开': 'No intact gift to open.',
    '没有交换券': 'No coupon left.',
    '其他玩家没有未封存礼物': 'No one else has an unsealed gift.',
    '没有未封存的礼物可以封存': 'No unsealed gift to seal.',
    '游戏已经结束': 'The game is over.',
    '现在不能行动': 'You cannot act right now.',
    '还没轮到这位玩家': 'It is not this player’s turn yet.',
    '未知的行动': 'Unknown action.',
    '请选择一件礼物': 'Choose a gift.',
    '只能拆开自己的礼物': 'You can only open your own gift.',
    '只能拆开完整的礼物': 'Only intact gifts can be opened.',
    '不能偷自己的礼物': 'You cannot take your own gift.',
    '礼物还在雪堆里': 'That gift is still in the pile.',
    '封存的礼物不可被偷': 'Sealed gifts cannot be taken.',
    '只能封存自己的礼物': 'You can only seal your own gift.',
    '这件礼物已经封存': 'That gift is already sealed.',
    '封存已达上限 2 件': 'You have already sealed 2 gifts.'
  };

  const DECIDING = {
    score: {
      zh: '总分最高',
      en: 'Highest total score'
    },
    intact: {
      zh: '同分，完整未封存礼物更多',
      en: 'Tied on score; more intact unsealed gifts'
    },
    sealed: {
      zh: '同分，封存件数更多',
      en: 'Tied on score; more sealed gifts'
    },
    random: {
      zh: '三项完全相同，随机定胜者',
      en: 'Tied on all criteria; winner chosen at random'
    }
  };

  function normalizeLanguage(value) {
    return value === 'en' ? 'en' : 'zh';
  }

  function readLanguage() {
    try {
      return normalizeLanguage(localStorage.getItem(LANG_KEY));
    } catch (error) {
      return 'zh';
    }
  }

  function saveLanguage(lang) {
    try {
      localStorage.setItem(LANG_KEY, normalizeLanguage(lang));
    } catch (error) {
      // 无法写入本地存储时，仅本次会话生效。
    }
  }

  function defaultNames(lang) {
    return (DEFAULT_NAMES[normalizeLanguage(lang)] || DEFAULT_NAMES.zh).slice();
  }

  function giftName(name, lang) {
    if (normalizeLanguage(lang) !== 'en') return name;
    return GIFT_NAME_EN[name] || name;
  }

  function reasonText(reason, lang) {
    if (normalizeLanguage(lang) !== 'en' || !reason) return reason;
    if (REASON_EN[reason]) return REASON_EN[reason];
    const sealLimit = /^封存已达上限 (\d+) 件$/.exec(reason);
    if (sealLimit) return `You have already sealed ${sealLimit[1]} gifts.`;
    return reason;
  }

  function decidingText(rule, lang) {
    const entry = DECIDING[rule] || DECIDING.score;
    return entry[normalizeLanguage(lang)] || entry.zh;
  }

  function decidingTextByChinese(text) {
    for (const key of Object.keys(DECIDING)) {
      if (DECIDING[key].zh === text) return DECIDING[key].en;
    }
    return text;
  }

  function packEn(label) {
    if (label === '薄纸') return 'Thin paper';
    if (label === '保温') return 'Thermal';
    return label;
  }

  function textOfGift(text) {
    // 把中文礼物名换成英文。只替换已知的礼物名，避免误伤玩家名字。
    let result = text;
    for (const key of Object.keys(GIFT_NAME_EN)) {
      result = result.split(key).join(GIFT_NAME_EN[key]);
    }
    return result;
  }

  function translateMeltParts(parts) {
    return parts
      .replace(/薄纸 −(\d+)/g, 'Thin paper −$1')
      .replace(/保温 −(\d+)/g, 'Thermal −$1')
      .replace(/破损额外 −(\d+)/g, 'damage −$1');
  }

  function translateText(text, lang) {
    if (normalizeLanguage(lang) !== 'en' || !text) return text;
    const source = text;
    let m;

    m = /^第 (\d+) 回合开始 · 起始玩家：(.+)$/.exec(source);
    if (m) return `Round ${m[1]} begins · first player: ${m[2]}`;

    m = /^行动顺序：(.+)$/.exec(source);
    if (m) return `Turn order: ${m[1]}`;

    m = /^(.+?) 触发空手保底：获得 1 张交换券，跳过行动。$/.exec(source);
    if (m) return `${m[1]} triggers Empty-Hand Safety: gains 1 coupon and skips the action.`;

    if (source === '礼物堆为空') return 'The gift pile is empty';
    if (source === '自己没有未封存礼物') return 'This player has no unsealed gift';
    if (source === '此前没有交换券') return 'This player had no coupon';
    if (source === '其他玩家没有未封存礼物（没有可偷目标）') return 'Other players have no unsealed gifts (no target)';

    m = /^(.+?) 没有可执行的行动，跳过本次行动（不触发空手保底）。$/.exec(source);
    if (m) return `${m[1]} has no legal action and skips the turn (no Empty-Hand Safety).`;

    if (source === '四种行动都不可用：雪堆为空、封存已达上限，且没有可拆开/可交换的目标。') {
      return 'All four actions are unavailable: the pile is empty, the seal limit is reached, and there is nothing to open or take.';
    }

    m = /^(.+?) 拆新：从雪堆取出「(.+?)」$/.exec(source);
    if (m) return `${m[1]} draws from the pile: “${textOfGift(m[2])}”`;

    m = /^(.+?)包装；仍是完整礼物，基础价值保密。$/.exec(source);
    if (m) return `${packEn(m[1])} packaging; still intact, base value hidden.`;

    m = /^(.+?) 拆开「(.+?)」：基础价值 (\d+)$/.exec(source);
    if (m) return `${m[1]} opens “${textOfGift(m[2])}”: base value ${m[3]}.`;

    m = /^(.+?)包装。本回合暴露保持 0，不融化；下一回合末才开始计暴露。$/.exec(source);
    if (m) return `${packEn(m[1])} packaging. Exposure stays 0 this round; it does not melt until the end of next round.`;

    m = /^(.+?) 用 1 张交换券换走 (.+?) 的「(.+?)」$/.exec(source);
    if (m) return `${m[1]} spends 1 coupon to take “${textOfGift(m[3])}” from ${m[2]}`;

    m = /^交换券：(.+?) −1，(.+?) \+1。$/.exec(source);
    if (m) return `Coupons: ${m[1]} −1, ${m[2]} +1.`;

    m = /^第 (\d+) 次被偷：立即破损，价值公开为 (\d+)。$/.exec(source);
    if (m) return `Theft #${m[1]}: immediately damaged; value is now public (${m[2]}).`;

    if (source === '本回合保持暴露 0：包装不融化，仅结算破损额外 −1。') {
      return 'Exposure stays 0 this round: packaging does not melt; only the extra −1 damage melt applies.';
    }

    m = /^沿用暴露 (\d+) 回合；本回合正常包装融化，并额外 −1。$/.exec(source);
    if (m) return `Keeps exposure ${m[1]}; packaging melts normally this round, plus −1 extra.`;

    m = /^第 (\d+) 次被偷：仍为完整，价值继续隐藏，不融化。$/.exec(source);
    if (m) return `Theft #${m[1]}: remains intact; value stays hidden; no melt.`;

    m = /^第 (\d+) 次被偷：仍为拆开，暴露 (\d+) 回合不变。$/.exec(source);
    if (m) return `Theft #${m[1]}: remains opened; exposure stays ${m[2]}.`;

    m = /^第 (\d+) 次被偷：仍为破损；破损额外 −1 不叠加。$/.exec(source);
    if (m) return `Theft #${m[1]}: remains damaged; the extra −1 does not stack.`;

    m = /^(.+?) 封存「(.+?)」：锁定 (\d+) 分（(\d+)\/(\d+)）$/.exec(source);
    if (m) return `${m[1]} seals “${textOfGift(m[2])}”: locks in ${m[3]} pts (${m[4]}/${m[5]}).`;

    if (source === '完整封存：揭示并锁定基础价值，不保留神秘 +1，不进入暴露计时。') {
      return 'Sealed intact: reveals and locks the base value; no +1 mystery bonus and no exposure timer.';
    }
    if (source === '停止融化；不可再被偷、不可交换、不可撤销。') {
      return 'Melting stops; it can no longer be taken, swapped, or unsealed.';
    }

    m = /^回合末融化：共下降 (\d+) 点$/.exec(source);
    if (m) return `End-of-round melt: ${m[1]} points lost in total.`;
    if (source === '回合末融化：本轮没有分数下降') return 'End-of-round melt: no points were lost this round.';

    m = /^(.+?)「(.+?)」：本回合新拆开，暴露保持 0，不融化。$/.exec(source);
    if (m) return `${m[1]} “${textOfGift(m[2])}”: newly opened this round; exposure stays 0 and it does not melt.`;

    m = /^(.+?)「(.+?)」：本回合新破损，包装不融化，仅破损额外 −(\d+)；暴露保持 (\d+)，现值 (\d+)。$/.exec(source);
    if (m) {
      return `${m[1]} “${textOfGift(m[2])}”: newly damaged this round; packaging does not melt, only −${m[3]} damage melt; exposure stays ${m[4]}, value ${m[5]}.`;
    }

    m = /^(.+?)「(.+?)」：保温未到节点（暴露 (\d+)），现值 (\d+)。$/.exec(source);
    if (m) {
      return `${m[1]} “${textOfGift(m[2])}”: thermal has not reached its next threshold (exposure ${m[3]}); value ${m[4]}.`;
    }

    m = /^(.+?)「(.+?)」：本回合无融化，现值 (\d+)。$/.exec(source);
    if (m) return `${m[1]} “${textOfGift(m[2])}”: no melt this round; value ${m[3]}.`;

    m = /^(.+?)「(.+?)」：(.+?)，已融尽，最低保持 0。$/.exec(source);
    if (m) {
      return `${m[1]} “${textOfGift(m[2])}”: ${translateMeltParts(m[3])}; fully melted, value stays at 0.`;
    }

    m = /^(.+?)「(.+?)」：(.+?)（暴露 (\d+)），现值 (\d+)。$/.exec(source);
    if (m) {
      return `${m[1]} “${textOfGift(m[2])}”: ${translateMeltParts(m[3])} (exposure ${m[4]}), value ${m[5]}.`;
    }

    m = /^蜡烛燃去一截：剩余 (\d+) 回合。$/.exec(source);
    if (m) return `The candle burns down: ${m[1]} rounds left.`;

    if (source === '蜡烛燃尽：剩余 0 回合，立即结算。') {
      return 'The candle burns out: 0 rounds left. Settling now.';
    }

    m = /^蜡烛燃尽，立即结算 · 胜者：(.+?)（(\d+) 分）$/.exec(source);
    if (m) return `The candle burns out. Final scores · Winner: ${m[1]} (${m[2]} pts).`;

    if (source === '交换券不计分。') return 'Coupons do not count toward the score.';

    const decided = decidingTextByChinese(source);
    if (decided !== source) return decided;

    return textOfGift(source);
  }

  function translateLogEntry(entry, lang) {
    if (normalizeLanguage(lang) !== 'en' || !entry) return entry;
    return {
      ...entry,
      text: translateText(entry.text, lang),
      details: Array.isArray(entry.details) ? entry.details.map((line) => translateText(line, lang)) : entry.details
    };
  }

  return {
    LANG_KEY,
    SUPPORTED,
    DEFAULT_NAMES,
    GIFT_NAME_EN,
    normalizeLanguage,
    readLanguage,
    saveLanguage,
    defaultNames,
    giftName,
    reasonText,
    decidingText,
    translateText,
    translateLogEntry
  };
});
