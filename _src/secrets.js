/*
 * 融雪交换 · 雪夜秘密
 * ------------------------------------------------------------
 * 这里的成就与信件是给收礼人慢慢发现的小东西。
 * 它们不参与规则结算，也不会影响任何人的胜负。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SnowSwapSecrets = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ACHIEVEMENTS = [
    {
      id: 'first-snow',
      icon: 'snow',
      title: { zh: '第一片雪', en: 'First Snowflake' },
      hint: {
        zh: '把一局游戏走到蜡烛燃尽。',
        en: 'Play a game until the candle burns out.'
      },
      description: {
        zh: '你陪一支蜡烛走到了尽头。',
        en: 'You stayed with a candle until the very end.'
      }
    },
    {
      id: 'four-weathers',
      icon: 'sparkle',
      title: { zh: '四种天气', en: 'Four Kinds of Weather' },
      hint: {
        zh: '四种行动，各做一次。',
        en: 'Try all four actions in one game.'
      },
      description: {
        zh: '拆新、拆开看、交换、封存——你在一局里都试过了。',
        en: 'Draw, open, swap, seal — you tried them all in a single game.'
      }
    },
    {
      id: 'sealed-warmth',
      icon: 'seal',
      title: { zh: '把温暖锁起来', en: 'Lock the Warmth In' },
      hint: {
        zh: '同一局里，封存两件雪礼。',
        en: 'Seal two gifts in the same game.'
      },
      description: {
        zh: '你在一局里封存了两件雪礼，把温度留在了盒子里。',
        en: 'You sealed two gifts in one game and kept their warmth inside the boxes.'
      }
    },
    {
      id: 'ice-breaker',
      icon: 'eye',
      title: { zh: '破冰', en: 'Breaking the Ice' },
      hint: {
        zh: '让某件礼物的被偷次数走到 2。',
        en: 'Let a gift’s theft count reach 2.'
      },
      description: {
        zh: '一件雪礼在第二次被偷时，碎成了另一种模样。',
        en: 'A gift shattered into a different shape on its second theft.'
      }
    },
    {
      id: 'safety-net',
      icon: 'ticket',
      title: { zh: '雪中送炭', en: 'A Gift from the Snow' },
      hint: {
        zh: '空手、空堆，也没有可偷的目标。',
        en: 'Empty hands, empty pile, and no target to take.'
      },
      description: {
        zh: '空着手的时候，雪给你留了一张交换券。',
        en: 'With empty hands, the snow left you one extra coupon.'
      }
    },
    {
      id: 'intact-win',
      icon: 'gift',
      title: { zh: '完整如初', en: 'Still Intact' },
      hint: {
        zh: '赢的时候，还留着一份没拆的完整。',
        en: 'Win while keeping at least one intact, unsealed gift.'
      },
      description: {
        zh: '你赢了，怀里还抱着一件没拆的完整雪礼。',
        en: 'You won with a full, unopened gift still in your arms.'
      }
    },
    {
      id: 'tame-spirit',
      icon: 'crown',
      title: { zh: '驯雪记', en: 'Taming the Snow' },
      hint: {
        zh: '在人机模式中赢一次。',
        en: 'Win a game in Human vs. Snow Spirit mode.'
      },
      description: {
        zh: '你在雪灵的主场，赢过了她们。',
        en: 'You beat the Snow Spirits on their own turf.'
      }
    },
    {
      id: 'letter',
      icon: 'book',
      title: { zh: '雪夜来信', en: 'A Snow-Night Letter' },
      hint: {
        zh: '那颗星星，好像不只是装饰。',
        en: 'That little star is not just decoration.'
      },
      description: {
        zh: '你找到了那封藏在雪球里的信，也读到了祝福。',
        en: 'You found the letter hidden in the snow globe and read its blessing.'
      }
    },
    {
      id: 'secret-box',
      icon: 'lock',
      title: { zh: '雪夜秘密匣', en: 'The Secret Drawer' },
      hint: {
        zh: '试试对着蜡烛，或点一下左上角的雪。',
        en: 'Try the candle, or the snowflake in the top-left corner.'
      },
      description: {
        zh: '你打开了雪夜里的秘密匣。',
        en: 'You opened the Secret Drawer in the snow.'
      }
    },
    {
      id: 'wish',
      icon: 'flame',
      title: { zh: '许愿烛', en: 'Wish Candle' },
      hint: {
        zh: '蜡烛不只能用来照明。',
        en: 'A candle is not only for light.'
      },
      description: {
        zh: '你对着蜡烛，偷偷许了一个愿。',
        en: 'You secretly made a wish at the candle.'
      }
    }
  ];

  const LETTER = {
    title: {
      zh: '给拆到这封信的你',
      en: 'To Whoever Opened This Letter'
    },
    html: {
      zh: `
        <p class="letter__open">圣诞快乐。</p>
        <p>愿你今年的冬天，冷得有分寸，暖得很及时。愿你想见的人刚好有空，推开门的时候总有一盏灯亮着；愿热可可够甜，姜饼够脆，最后一块总有人留给你。</p>
        <p>礼物会融化，蜡烛会变短，交换券也会花完。但有些东西不会：有人记得你喜欢什么，有人愿意把最后一块姜饼分你一半，有人在你拆早了、换亏了、舍不得封存的时候，笑着说“没关系”。</p>
        <p>如果今年有些事没能留住，也没关系。雪下得再大，也会停；路再远，也有人在亮着灯等你回家。</p>
        <p class="letter__wish">愿你被爱，被等待，被温柔地留到最后。</p>
        <p>圣诞快乐。明年也要一起拆礼物。</p>
        <p class="letter__ps">P.S. 雪灵们让我转告你：她们已经尽力了。</p>
        <p class="letter__sign">—— 藏在雪球里的那个人</p>
      `,
      en: `
        <p class="letter__open">Merry Christmas.</p>
        <p>May this winter be cold in just the right amount, and warm exactly when you need it. May the people you want to see have time for you, and may there always be a light on when you open the door. May the cocoa be sweet, the gingerbread crisp, and the last piece always be left for you.</p>
        <p>Gifts melt, candles get shorter, and coupons eventually run out. But some things do not: someone remembers what you like, someone is willing to split the last piece of gingerbread with you, and someone says “it’s okay” when you opened too early, traded at a loss, or couldn’t bear to seal something just yet.</p>
        <p>If a few things slipped away this year, that is okay too. However hard the snow falls, it stops; however long the road is, someone leaves a light on for you.</p>
        <p class="letter__wish">May you be loved, awaited, and gently kept to the very end.</p>
        <p>Merry Christmas. Let’s open gifts together again next year.</p>
        <p class="letter__ps">P.S. The Snow Spirits asked me to tell you: they really did their best.</p>
        <p class="letter__sign">— The one who hid this in the snow globe</p>
      `
    }
  };

  function language(value) {
    return value === 'en' ? 'en' : 'zh';
  }

  function getAchievements(value) {
    const which = language(value);
    return ACHIEVEMENTS.map((item) => ({
      id: item.id,
      icon: item.icon,
      title: item.title[which],
      hint: item.hint[which],
      description: item.description[which]
    }));
  }

  function getLetter(value) {
    const which = language(value);
    return {
      title: LETTER.title[which],
      html: LETTER.html[which]
    };
  }

  return {
    getAchievements,
    getLetter
  };
});
