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

  const ACHIEVEMENTS = Object.freeze([
    {
      id: 'first-snow',
      title: '第一片雪',
      icon: 'snow',
      hint: '把一局游戏走到蜡烛燃尽。',
      description: '你陪一支蜡烛走到了尽头。'
    },
    {
      id: 'four-weathers',
      title: '四种天气',
      icon: 'sparkle',
      hint: '四种行动，各做一次。',
      description: '拆新、拆开看、交换、封存——你在一局里都试过了。'
    },
    {
      id: 'sealed-warmth',
      title: '把温暖锁起来',
      icon: 'seal',
      hint: '同一局里，封存两件雪礼。',
      description: '你在一局里封存了两件雪礼，把温度留在了盒子里。'
    },
    {
      id: 'ice-breaker',
      title: '破冰',
      icon: 'eye',
      hint: '让某件礼物的被偷次数走到 2。',
      description: '一件雪礼在第二次被偷时，碎成了另一种模样。'
    },
    {
      id: 'safety-net',
      title: '雪中送炭',
      icon: 'ticket',
      hint: '空手、空堆，也没有可偷的目标。',
      description: '空着手的时候，雪给你留了一张交换券。'
    },
    {
      id: 'intact-win',
      title: '完整如初',
      icon: 'gift',
      hint: '赢的时候，还留着一份没拆的完整。',
      description: '你赢了，怀里还抱着一件没拆的完整雪礼。'
    },
    {
      id: 'tame-spirit',
      title: '驯雪记',
      icon: 'crown',
      hint: '在人机模式中赢一次。',
      description: '你在雪灵的主场，赢过了她们。'
    },
    {
      id: 'letter',
      title: '雪夜来信',
      icon: 'book',
      hint: '那颗星星，好像不只是装饰。',
      description: '你找到了那封藏在雪球里的信，也读到了祝福。'
    },
    {
      id: 'secret-box',
      title: '雪夜秘密匣',
      icon: 'lock',
      hint: '试试对着蜡烛，或点一下左上角的雪。',
      description: '你打开了雪夜里的秘密匣。'
    },
    {
      id: 'wish',
      title: '许愿烛',
      icon: 'flame',
      hint: '蜡烛不只能用来照明。',
      description: '你对着蜡烛，偷偷许了一个愿。'
    }
  ]);

  const LETTER_TITLE = '给拆到这封信的你';

  const LETTER_HTML = `
    <p class="letter__open">圣诞快乐。</p>
    <p>愿你今年的冬天，冷得有分寸，暖得很及时。愿你想见的人刚好有空，推开门的时候总有一盏灯亮着；愿热可可够甜，姜饼够脆，最后一块总有人留给你。</p>
    <p>礼物会融化，蜡烛会变短，交换券也会花完。但有些东西不会：有人记得你喜欢什么，有人愿意把最后一块姜饼分你一半，有人在你拆早了、换亏了、舍不得封存的时候，笑着说“没关系”。</p>
    <p>如果今年有些事没能留住，也没关系。雪下得再大，也会停；路再远，也有人在亮着灯等你回家。</p>
    <p class="letter__wish">愿你被爱，被等待，被温柔地留到最后。</p>
    <p>圣诞快乐。明年也要一起拆礼物。</p>
    <p class="letter__ps">P.S. 雪灵们让我转告你：她们已经尽力了。</p>
    <p class="letter__sign">—— 藏在雪球里的那个人</p>
  `;

  const LETTER_SIGNATURE = '—— 藏在雪球里的那个人';

  return {
    ACHIEVEMENTS,
    LETTER_TITLE,
    LETTER_HTML,
    LETTER_SIGNATURE
  };
});
