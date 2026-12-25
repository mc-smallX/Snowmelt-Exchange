(function () {
  'use strict';

  const E = window.SnowSwapEngine;
  const Art = window.SnowSwapArt;
  const SnowAI = window.SnowSwapAI;
  const Secrets = window.SnowSwapSecrets;
  const I18n = window.SnowSwapI18n;
  if (!E || !Art || !SnowAI || !Secrets || !I18n) {
    console.error('融雪交换：引擎、美术、雪灵、秘密或语言模块未加载。');
    return;
  }
  let lang = I18n.normalizeLanguage(I18n.readLanguage());
  const L = (zh, en) => (lang === 'en' ? en : zh);

  const AI_THINK_MS = 760;
  const AI_SKIP_MS = 620;
  const AI_ACTION_DELAY_MS = 560;
  const SECRETS_KEY = 'rongxue-secrets-v1';
  let ACHIEVEMENTS = [];
  let ACHIEVEMENT_MAP = new Map();
  const TUTORIAL_ROUNDS = 4;
  const TUTORIAL_STEPS = [
    {
      action: 'draw',
      icon: 'gift',
      label: '拆新',
      labelEn: 'Draw',
      title: '先拆一件新雪礼',
      titleEn: 'Start by drawing a new gift',
      body: '点下方「拆新」，从雪堆里取一件。这个行动不花交换券。',
      bodyEn: 'Click “Draw” below to take one gift from the pile. Drawing costs no coupon.',
      tip: '顶部的「剩余回合」就是蜡烛还能烧多久，燃尽就结算。雪堆里的礼物，基础价值暂时保密。',
      tipEn: 'The “Rounds left” pill at the top shows how long the candle lasts; when it burns out, the game settles. Gift values in the pile stay hidden for now.'
    },
    {
      action: 'open',
      icon: 'eye',
      label: '拆开看',
      labelEn: 'Open',
      title: '拆开看看它值多少',
      titleEn: 'Open it and see what it is worth',
      body: '点「拆开看」，再点你手里那件雪礼。',
      bodyEn: 'Click “Open”, then click the gift in your hand.',
      tip: '拆开后公开基础价值，当回合不融化。卡片上的「暴露」是已暴露回合数，「下回合」是下回合末预计融化。',
      tipEn: 'Opening reveals the base value, and it does not melt this round. “Exposure” is how many rounds it has been exposed; “Next round” is the projected melt at the end of next round.'
    },
    {
      action: 'seal',
      icon: 'seal',
      label: '封存',
      labelEn: 'Seal',
      title: '把看过的温暖锁起来',
      titleEn: 'Lock the warmth in',
      body: '点「封存」，把刚拆开的那件雪礼封好。',
      bodyEn: 'Click “Seal” and seal the gift you just opened.',
      tip: '封存后价值锁定、不再融化，也不能再被偷或交换；每人最多封存 2 件。',
      tipEn: 'Sealing locks its current value. It stops melting and can no longer be taken or swapped; each player may seal at most 2 gifts.'
    },
    {
      action: 'swap',
      icon: 'swap',
      label: '交换',
      labelEn: 'Swap',
      title: '用一张交换券，换一件礼物',
      titleEn: 'Spend one coupon to take a gift',
      body: '点「交换」，再从雪灵老师手里选一件。',
      bodyEn: 'Click “Swap”, then choose one of the Snow Spirit teacher’s gifts.',
      tip: '交换要花 1 张交换券；被换走的人会得到 1 张。礼物第二次被偷时会破损。',
      tipEn: 'A swap costs 1 coupon, and the player who lost the gift gets 1. A gift becomes damaged on its second theft.'
    }
  ];
  const ACTION_ORDER = ['draw', 'open', 'swap', 'seal'];
  const ACTION_META = {
    draw: {
      label: '拆新',
      labelEn: 'Draw',
      icon: 'gift',
      hint: '从雪堆取一件',
      hintEn: 'Take one from the pile',
      target: ''
    },
    open: {
      label: '拆开看',
      labelEn: 'Open',
      icon: 'eye',
      hint: '公开价值，开始融化',
      hintEn: 'Reveal value, start melting',
      target: '选择一件自己的完整礼物拆开',
      targetEn: 'Choose one of your intact gifts to open'
    },
    swap: {
      label: '交换',
      labelEn: 'Swap',
      icon: 'swap',
      hint: '支付 1 券，换走礼物',
      hintEn: 'Spend 1 coupon, take a gift',
      target: '选择其他玩家的一件未封存礼物',
      targetEn: 'Choose an unsealed gift from another player'
    },
    seal: {
      label: '封存',
      labelEn: 'Seal',
      icon: 'seal',
      hint: '锁定价值，不可反悔',
      hintEn: 'Lock the value for good',
      target: '选择自己的一件未封存礼物封存',
      targetEn: 'Choose one of your unsealed gifts to seal'
    }
  };
  const LOG_ICONS = {
    round: 'snow',
    action: 'gift',
    melt: 'flame',
    candle: 'flame',
    safety: 'ticket',
    block: 'alert',
    settle: 'crown'
  };
  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  const els = {
    app: $('#app'),
    topCandle: $('#topCandle'),
    headerRulesBtn: $('#headerRulesBtn'),
    headerRestartBtn: $('#headerRestartBtn'),
    turnBar: $('#turnBar'),
    tutorialPanel: $('#tutorialPanel'),
    players: $('#players'),
    candleCard: $('#candleCard'),
    logList: $('#logList'),
    dock: $('#dock'),
    toastStack: $('#toastStack'),
    secretToastStack: $('#secretToastStack'),
    confetti: $('#confetti'),
    overlay: $('#overlay'),
    overlayScrim: $('#overlayScrim'),
    modal: $('#modal'),
    modalContent: $('#modalContent'),
    snowCanvas: $('#snowCanvas')
  };

  let state = null;
  let gameStarted = false;
  let busy = false;
  let armedAction = null;
  let pendingAction = null;
  let advanceTimer = null;
  let aiTimer = null;
  let aiThinking = false;
  let aiSeats = new Set();
  let tutorialMode = false;
  let overlayHideTimer = null;
  let lastLogCount = -1;
  let lastConfig = { playerCount: 4, names: I18n.defaultNames(lang), mode: 'ai' };
  let setupDraft = { count: 4, names: I18n.defaultNames(lang), mode: 'ai', returnTo: 'welcome' };
  let secretProgress = { unlocked: {} };
  let gameMeta = freshGameMeta();
  let modal = {
    open: false,
    dismissible: true,
    kind: null,
    onDismiss: null,
    actions: {},
    lastFocus: null
  };
  let snow = null;

  /* ============================================================
   * 转义与小组件
   * ========================================================== */

  const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
  }
  function attr(value) {
    return esc(value);
  }
  function icon(name, className) {
    return `<svg class="icon${className ? ` ${className}` : ''}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  }

  function languageLabel() {
    return lang === 'en' ? '中文' : 'EN';
  }

  function languageTitle() {
    return lang === 'en' ? 'Switch to Chinese' : '切换到英文';
  }

  function syncChrome() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = L('融雪交换 · 一份会融化的圣诞礼物', 'Snowmelt Swap · A Melting Christmas Gift Exchange');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      meta.setAttribute('content', L(
        '《融雪交换》——一款会融化的圣诞礼物交换游戏。十件雪礼、八段蜡烛，可同屏轮流，也可独自挑战雪灵，在雪停之前把温暖留住。',
        'Snowmelt Swap — a cozy Christmas gift-exchange game. Ten gifts, eight rounds by candlelight; play on one screen or face the Snow Spirits. Keep the warmth until the snow stops.'
      ));
    }
    const brand = $('.brand');
    if (brand) brand.setAttribute('aria-label', L('融雪交换', 'Snowmelt Swap'));
    const brandTitle = $('.brand__title');
    if (brandTitle) brandTitle.textContent = L('融雪交换', 'Snowmelt Swap');
    const brandSeal = $('.brand__seal');
    if (brandSeal) {
      brandSeal.setAttribute('aria-label', L('打开雪夜秘密匣', 'Open the Secret Drawer'));
      brandSeal.setAttribute('title', L('雪夜秘密匣', 'Secret Drawer'));
    }
    if (els.headerRulesBtn) {
      const span = els.headerRulesBtn.querySelector('span');
      if (span) span.textContent = L('规则书', 'Rulebook');
      els.headerRulesBtn.setAttribute('aria-label', L('打开规则书', 'Open the rulebook'));
    }
    if (els.headerRestartBtn) {
      const span = els.headerRestartBtn.querySelector('span');
      if (span) span.textContent = L('重新开局', 'Restart');
      els.headerRestartBtn.setAttribute('aria-label', L('重新开局', 'Restart the game'));
    }
    const logTitle = $('.log-card .panel-title');
    if (logTitle) logTitle.textContent = L('炉边纪事', 'Fireside Log');
    const playfield = $('.playfield');
    if (playfield) playfield.setAttribute('aria-label', L('雪礼交换桌', 'Gift exchange table'));
    const sidebar = $('.sidebar');
    if (sidebar) sidebar.setAttribute('aria-label', L('蜡烛与记录', 'Candle and log'));
    const logList = $('#logList');
    if (logList) logList.setAttribute('aria-label', L('游戏事件记录', 'Game event log'));
    const dock = $('#dock');
    if (dock) dock.setAttribute('aria-label', L('本回合行动', 'Actions for this turn'));
    const langBtn = $('#langBtn');
    if (langBtn) {
      const label = $('#langBtnLabel');
      if (label) label.textContent = languageLabel();
      langBtn.setAttribute('aria-label', languageTitle());
      langBtn.setAttribute('title', languageTitle());
    }
  }

  function toggleLanguage() {
    const oldDefaults = I18n.defaultNames(lang);
    lang = lang === 'en' ? 'zh' : 'en';
    I18n.saveLanguage(lang);
    const newDefaults = I18n.defaultNames(lang);
    const swapDefaults = (names) => {
      if (names.length >= oldDefaults.length && oldDefaults.every((value, index) => names[index] === value)) {
        return newDefaults.slice();
      }
      return names;
    };
    lastConfig.names = swapDefaults(lastConfig.names);
    setupDraft.names = swapDefaults(setupDraft.names);
    if (els.toastStack) els.toastStack.innerHTML = '';
    if (els.secretToastStack) els.secretToastStack.innerHTML = '';
    refreshSecretLanguage();
    syncChrome();
    if (modal.open && modal.kind === 'welcome') {
      openWelcome();
      return;
    }
    if (modal.open) {
      // 语言按钮只放在欢迎页和顶栏，因此这里理论上不可达；若从别处触发，回到当前牌桌。
      closeModal({ restoreFocus: false });
    }
    if (state) renderAll({ forceLogScroll: false });
    else openWelcome();
  }

  function actionLabel(key) {
    const meta = ACTION_META[key];
    return meta ? L(meta.label, meta.labelEn) : key;
  }

  function actionHint(key) {
    const meta = ACTION_META[key];
    return meta ? L(meta.hint, meta.hintEn) : '';
  }

  function actionTarget(key) {
    const meta = ACTION_META[key];
    return meta ? L(meta.target, meta.targetEn) : '';
  }

  function stepText(step, field) {
    return L(step[field], step[`${field}En`]);
  }

  function reasonLabel(reason) {
    return I18n.reasonText(reason, lang);
  }

  function clearToastStacks() {
    if (els.toastStack) els.toastStack.innerHTML = '';
    if (els.secretToastStack) els.secretToastStack.innerHTML = '';
  }

  function giftName(gift) {
    return I18n.giftName(gift.name, lang);
  }

  function playerStyle(playerId) {
    return Art.PLAYER_STYLES[playerId % Art.PLAYER_STYLES.length];
  }
  function token(playerId, extraClass) {
    const style = playerStyle(playerId);
    return `<span class="token${extraClass ? ` ${extraClass}` : ''}" style="--accent:${style.accent};--soft:${style.soft};--ink:${style.ink}" aria-hidden="true">${icon(style.icon)}</span>`;
  }
  function activeId() {
    return state ? state.active : 0;
  }
  function activePlayer() {
    return state ? state.players[activeId()] : null;
  }
  function playerName(playerId) {
    return state && state.players[playerId] ? state.players[playerId].name : '';
  }
  function playerIsAi(playerId) {
    return aiSeats.has(playerId);
  }
  function activeIsAi() {
    return Boolean(state) && playerIsAi(state.active);
  }
  function humanCanAct() {
    return Boolean(state) && !activeIsAi() && !aiThinking;
  }
  function aiBadge(extraClass) {
    return `<span class="ai-badge${extraClass ? ` ${extraClass}` : ''}" title="${L('由雪灵 AI 操作', 'Played by a Snow Spirit')}">${icon('snow')}${L('雪灵', 'AI')}</span>`;
  }
  function formatPackaging(gift) {
    return gift.packaging === 'thin' ? L('薄纸', 'Thin paper') : L('保温', 'Thermal');
  }
  function formatStatus(gift) {
    const labels = {
      intact: L('完整', 'Intact'),
      opened: L('拆开', 'Opened'),
      damaged: L('破损', 'Damaged'),
      sealed: L('封存', 'Sealed')
    };
    return labels[gift.status] || gift.status;
  }

  /* ============================================================
   * 弹窗管理
   * ========================================================== */

  function focusableInModal() {
    return $$(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      els.modalContent
    ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
  }

  function showModal(options) {
    const opts = options || {};
    const wasOpen = modal.open;
    const previousFocus = wasOpen ? modal.lastFocus : document.activeElement;
    clearTimeout(overlayHideTimer);

    els.modal.className = `modal modal--${opts.variant || 'confirm'}`;
    els.modalContent.innerHTML = opts.html || '';
    els.overlay.hidden = false;
    els.overlay.dataset.kind = opts.kind || opts.variant || 'confirm';
    document.body.classList.add('modal-open');
    els.app.inert = true;

    // 强制重排，让更换内容时也能重新播放入场动画。
    void els.modal.offsetWidth;
    els.modal.classList.add('is-entering');
    void els.overlay.offsetWidth;
    els.overlay.classList.add('is-open');

    modal = {
      open: true,
      dismissible: opts.dismissible !== false,
      kind: opts.kind || opts.variant || 'confirm',
      onDismiss: typeof opts.onDismiss === 'function' ? opts.onDismiss : null,
      actions: opts.actions || {},
      lastFocus: previousFocus
    };

    requestAnimationFrame(() => {
      if (!modal.open) return;
      let target = opts.focusSelector ? els.modalContent.querySelector(opts.focusSelector) : null;
      if (!target) target = els.modalContent.querySelector('[data-autofocus]');
      if (!target) target = focusableInModal()[0];
      if (!target) target = els.modal;
      if (target && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    });
  }

  function closeModal(options) {
    const opts = options || {};
    if (!modal.open) return;
    const closing = modal;
    const callback = opts.dismiss ? closing.onDismiss : null;

    modal.open = false;
    els.overlay.classList.remove('is-open');
    els.modal.classList.remove('is-entering');
    document.body.classList.remove('modal-open');
    els.app.inert = false;

    clearTimeout(overlayHideTimer);
    overlayHideTimer = setTimeout(() => {
      if (modal.open) return;
      els.overlay.hidden = true;
      if (
        opts.restoreFocus !== false &&
        closing.lastFocus &&
        document.contains(closing.lastFocus) &&
        typeof closing.lastFocus.focus === 'function'
      ) {
        closing.lastFocus.focus({ preventScroll: true });
      }
    }, 220);

    if (callback) callback();
  }

  function dismissModal() {
    if (!modal.open || !modal.dismissible) return;
    closeModal({ dismiss: true });
  }

  function trapModalFocus(event) {
    if (!modal.open || event.key !== 'Tab') return;
    const candidates = focusableInModal();
    if (candidates.length === 0) {
      event.preventDefault();
      els.modal.focus({ preventScroll: true });
      return;
    }
    const first = candidates[0];
    const last = candidates[candidates.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !els.modalContent.contains(active)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (active === last || !els.modalContent.contains(active)) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  /* ============================================================
   * 雪夜秘密：隐藏成就、信件与彩蛋
   * ========================================================== */

  function freshGameMeta() {
    return { actions: new Set(), seals: 0, gameEnded: false, newAchievements: [] };
  }

  function refreshSecretLanguage() {
    ACHIEVEMENTS = Secrets.getAchievements(lang);
    ACHIEVEMENT_MAP = new Map(ACHIEVEMENTS.map((item) => [item.id, item]));
  }

  function loadSecretProgress() {
    try {
      const raw = localStorage.getItem(SECRETS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const unlocked = parsed && parsed.unlocked && typeof parsed.unlocked === 'object' ? parsed.unlocked : null;
      if (!unlocked) return;
      const valid = {};
      for (const item of ACHIEVEMENTS) {
        if (unlocked[item.id]) valid[item.id] = true;
      }
      secretProgress.unlocked = valid;
    } catch (error) {
      // file:// 或隐私模式下无法写入本地存储时，秘密只活在本次会话里。
    }
  }

  function saveSecretProgress() {
    try {
      localStorage.setItem(SECRETS_KEY, JSON.stringify({ unlocked: secretProgress.unlocked }));
    } catch (error) {
      // 静默降级为本次会话内成就。
    }
  }

  function secretUnlocked(id) {
    return Boolean(secretProgress.unlocked[id]);
  }

  function unlockAchievement(id, options) {
    const def = ACHIEVEMENT_MAP.get(id);
    if (!def || secretUnlocked(id)) return false;
    secretProgress.unlocked[id] = true;
    saveSecretProgress();
    if (gameMeta && Array.isArray(gameMeta.newAchievements)) gameMeta.newAchievements.push(id);
    if (!options || options.silent !== true) showSecretToast(def);
    return true;
  }

  function showSecretToast(def) {
    if (!els.secretToastStack) return;
    const toast = document.createElement('div');
    toast.className = 'secret-toast';
    toast.innerHTML = `
      <span class="secret-toast__icon">${icon(def.icon)}</span>
      <span class="secret-toast__copy">
        <small>${L('雪夜秘密 · 已收进秘密匣', 'Snow-night secret · added to the drawer')}</small>
        <strong></strong>
      </span>`;
    toast.querySelector('strong').textContent = def.title;
    els.secretToastStack.appendChild(toast);
    while (els.secretToastStack.children.length > 2) {
      els.secretToastStack.removeChild(els.secretToastStack.firstElementChild);
    }
    setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => { if (toast.parentNode) toast.remove(); }, 280);
    }, 3600);
  }

  function evaluateSettlementSecrets() {
    if (!state || !state.settlement || !gameMeta || gameMeta.gameEnded) return;
    gameMeta.gameEnded = true;
    unlockAchievement('first-snow', { silent: true });
    const winnerId = state.settlement.winnerId;
    if (playerIsAi(winnerId)) return;
    const winnerRow = state.settlement.rankings.find((row) => row.playerId === winnerId);
    if (winnerRow && winnerRow.intactCount > 0) {
      unlockAchievement('intact-win', { silent: true });
    }
    if (aiSeats.size > 0) {
      unlockAchievement('tame-spirit', { silent: true });
    }
  }

  function settlementSecretLine() {
    const ids = Array.from(new Set(gameMeta ? gameMeta.newAchievements : []));
    const names = ids.map((id) => ACHIEVEMENT_MAP.get(id)).filter(Boolean).map((item) => item.title);
    if (names.length === 0) return '';
    return `
      <p class="settle__secrets">
        ${icon('sparkle')}
        <span>${L(`雪夜秘密匣里多了 ${names.length} 件小事：${esc(names.join('、'))}`, `${names.length} little ${names.length === 1 ? 'thing' : 'things'} found their way into the Secret Drawer: ${esc(names.join(', '))}`)}</span>
      </p>`;
  }

  function letterHTML() {
    const letter = Secrets.getLetter(lang);
    return `
      <div class="letter">
        <button class="modal-close letter__close" type="button" data-modal-close aria-label="${L('把信折好', 'Fold the letter')}">${icon('close')}</button>
        <div class="letter__top">
          <span class="letter__stamp" aria-hidden="true">${icon('snow')}</span>
          <p class="letter__kicker">One last thing, hidden in the snow</p>
        </div>
        <h2 class="letter__title" id="modalTitle">${esc(letter.title)}</h2>
        <div class="letter__body">${letter.html}</div>
        <div class="letter__actions">
          <button class="btn letter__btn" type="button" data-modal-action="cabinet">${icon('lock')}${L('打开秘密匣', 'Open the Secret Drawer')}</button>
          <button class="btn letter__btn letter__btn--primary" type="button" data-modal-close>${icon('check')}${L('把信折好', 'Fold the letter')}</button>
        </div>
      </div>`;
  }

  function openLetter(options) {
    const opts = options || {};
    const from = opts.from === 'cabinet' ? 'cabinet' : 'welcome';
    const cabinetReturnTo = opts.cabinetReturnTo === 'welcome' ? 'welcome' : 'game';
    unlockAchievement('letter', { silent: true });
    showModal({
      html: letterHTML(),
      variant: 'letter',
      kind: 'letter',
      dismissible: true,
      onDismiss: from === 'welcome'
        ? () => openWelcome()
        : () => openSecretCabinet({ returnTo: cabinetReturnTo, source: 'letter' }),
      focusSelector: '.letter .modal-close',
      actions: {
        cabinet: () => openSecretCabinet({
          returnTo: from === 'welcome' ? 'welcome' : cabinetReturnTo,
          source: 'letter'
        })
      }
    });
  }

  function secretCabinetHTML() {
    const count = ACHIEVEMENTS.filter((item) => secretUnlocked(item.id)).length;
    const allFound = count === ACHIEVEMENTS.length;
    const cards = ACHIEVEMENTS.map((item) => {
      const found = secretUnlocked(item.id);
      return `
        <article class="secret-card ${found ? 'is-unlocked' : 'is-locked'}">
          <span class="secret-card__icon">${icon(found ? item.icon : 'lock')}</span>
          <div class="secret-card__copy">
            <p class="secret-card__kicker">${found ? 'Found' : 'Still hidden'}</p>
            <h3>${found ? esc(item.title) : L('？？？', '???')}</h3>
            <p>${esc(found ? item.description : item.hint)}</p>
          </div>
          ${found ? `<span class="secret-card__mark" aria-hidden="true">${icon('check')}</span>` : ''}
        </article>`;
    }).join('');
    return `
      <div class="secrets">
        <button class="modal-close secrets__close" type="button" data-modal-close aria-label="${L('合上秘密匣', 'Close the Secret Drawer')}">${icon('close')}</button>
        <div class="secrets__head">
          <p class="modal__eyebrow">The Secret Drawer</p>
          <h2 class="modal__title" id="modalTitle">${L('雪夜秘密匣', 'The Secret Drawer')}</h2>
          <p class="modal__lead">${L('有些小事不该大声说出来，只好藏在这里。', 'Some little things should not be said too loudly, so they live here.')}<br>${L(`已经找到 <strong>${count}</strong> / ${ACHIEVEMENTS.length} 个雪夜秘密。`, `Found <strong>${count}</strong> / ${ACHIEVEMENTS.length} snow-night secrets.`)}</p>
        </div>
        <div class="secret-list">${cards}</div>
        <div class="secrets__letter">
          <div class="secrets__letter-copy">
            ${icon('book')}
            <div>
              <strong>${L('雪球里还藏着一封信', 'There is also a letter in the snow globe')}</strong>
              <span>${L('写给拆到这里的你。', 'For whoever made it this far.')}</span>
            </div>
          </div>
          <button class="btn btn--ghost" type="button" data-modal-action="letter">
            ${secretUnlocked('letter') ? L('再读一遍', 'Read it again') : L('拆开那封信', 'Open the letter')}
          </button>
        </div>
        <p class="secrets__foot">${allFound ? L('所有的秘密都醒了。圣诞快乐。', 'Every secret is awake now. Merry Christmas.') : L('雪会停，礼物会融，但祝福不会。', 'The snow will stop, the gifts will melt, but the blessing will not.')}</p>
      </div>`;
  }

  function openSecretCabinet(options) {
    const opts = options || {};
    const returnTo = opts.returnTo === 'welcome' ? 'welcome' : 'game';
    unlockAchievement('secret-box', { silent: true });
    if (opts.source === 'candle') unlockAchievement('wish', { silent: true });
    showModal({
      html: secretCabinetHTML(),
      variant: 'secrets',
      kind: 'secrets',
      dismissible: true,
      onDismiss: returnTo === 'welcome' ? () => openWelcome() : null,
      focusSelector: '.secrets .modal-close',
      actions: {
        letter: () => openLetter({ from: 'cabinet', cabinetReturnTo: returnTo })
      }
    });
  }

  /* ============================================================
   * 欢迎页、设置页、规则书
   * ========================================================== */

  function welcomeHTML() {
    return `
      <div class="welcome">
        <button class="welcome__lang" type="button" data-ui="toggle-lang" aria-label="${attr(languageTitle())}" title="${attr(languageTitle())}">
          ${icon('globe')}<span>${esc(languageLabel())}</span>
        </button>
        <div class="welcome__copy">
          <p class="welcome__eyebrow">A Cozy Christmas Exchange</p>
          <h1 class="welcome__title${lang === 'en' ? ' welcome__title--en' : ''}" id="modalTitle" tabindex="-1">
            <span>${L('融雪', 'Snowmelt')}</span>
            <span>${L('交换', 'Swap')}<button class="title-mark" type="button" data-ui="open-letter" aria-label="${L('打开藏在星星里的信', 'Open the letter hidden in the star')}" title="${L('星星里好像藏着一封信', 'There might be a letter in this star')}">✦</button></span>
          </h1>
          <p class="welcome__tagline">${L('有些礼物，握得越久，越舍不得拆。<br>可雪，一直在下。', 'Some gifts are harder to open the longer you hold them.<br>Meanwhile, the snow keeps falling.')}</p>
          <p class="welcome__lead">${L('一支蜡烛，几件雪礼，几位朋友。<br>在雪停之前，把温暖留住。', 'One candle, a few gifts, a few friends.<br>Keep the warmth until the snow stops.')}</p>
          <div class="welcome__modes">
            <span>${icon('users')}${L('同屏轮流', 'Same-screen play')}</span>
            <span>${icon('snow')}${L('挑战雪灵', 'Challenge the Snow Spirits')}</span>
          </div>
          <div class="welcome__actions">
            <button class="btn btn--primary btn--large" type="button" data-modal-action="start" data-autofocus>
              <span>${L('开始交换', 'Start the exchange')}</span>${icon('arrow-right')}
            </button>
            <button class="btn btn--ghost btn--large btn--tutorial" type="button" data-modal-action="tutorial" title="${L('4 回合雪夜小课', 'A 4-round snow lesson')}" aria-label="${L('新手引导：4 回合雪夜小课', 'Tutorial: a 4-round snow lesson')}">
              ${icon('sparkle')}<span>${L('新手引导', 'Tutorial')}</span>
            </button>
            <button class="btn btn--ghost btn--large" type="button" data-modal-action="rules">
              ${icon('book')}<span>${L('先读规则', 'Read the rules')}</span>
            </button>
          </div>
          <dl class="welcome__facts">
            <div><dt>2–4</dt><dd>${L('位玩家', 'players')}</dd></div>
            <div><dt>8</dt><dd>${L('个回合', 'rounds')}</dd></div>
            <div><dt>6–10</dt><dd>${L('件雪礼', 'gifts')}</dd></div>
          </dl>
        </div>
        <div class="welcome__art">
          <button class="globe-secret" type="button" data-ui="open-letter" aria-label="${L('打开藏在雪球里的信', 'Open the letter hidden in the snow globe')}" title="${L('雪球里好像藏着一封信', 'There might be a letter in the snow globe')}">
            ${Art.globeSVG(lang)}
          </button>
          <p class="welcome__note">${L('“礼物会融化，心意不会。”', '“Gifts melt. Kindness stays.”')}</p>
        </div>
      </div>`;
  }

  function openWelcome() {
    if (!gameStarted || !state) els.app.hidden = true;
    showModal({
      html: welcomeHTML(),
      variant: 'welcome',
      kind: 'welcome',
      dismissible: false,
      focusSelector: '#modalTitle',
      actions: {
        tutorial: () => startTutorial(),
        start: () => openSetup({
          count: lastConfig.playerCount,
          names: lastConfig.names,
          mode: lastConfig.mode,
          returnTo: 'welcome'
        }),
        rules: () => openRules('welcome')
      }
    });
  }

  function setupPlayerLabel(index, mode) {
    if (mode === 'ai') return index === 0 ? L('你', 'You') : L(`雪灵 ${index}`, `Snow Spirit ${index}`);
    return L(`玩家 ${index + 1}`, `Player ${index + 1}`);
  }

  function setupModeNote(mode) {
    if (mode === 'ai') {
      return L(
        '雪灵不会看未公开的基础价值，会偶尔失手，也更愿意互相切磋——不会专门围猎你。',
        'The Snow Spirits only use public information, slip up now and then, and are more interested in trading among themselves than ganging up on you.'
      );
    }
    return L(
      '所有人共用一块屏幕，依次操作；完整礼物的价值对所有人保密。',
      'Everyone shares one screen and takes turns. Intact gift values stay hidden from all players.'
    );
  }

  function setupPlayerRow(index, name, count, mode) {
    const label = setupPlayerLabel(index, mode);
    return `
      <div class="setup-player${index >= count ? ' is-off' : ''}" data-setup-row="${index}">
        ${token(index, 'token--sm')}
        <label class="setup-player__field">
          <span data-setup-label="${index}">${esc(label)}</span>
          <input
            type="text"
            name="player${index}"
            data-setup-name="${index}"
            maxlength="10"
            autocomplete="off"
            spellcheck="false"
            value="${attr(name)}"
            placeholder="${attr(I18n.defaultNames(lang)[index])}"
            aria-label="${attr(L(`${label}的名字`, `Name for ${label}`))}"
            ${index >= count ? 'disabled' : ''}
          >
        </label>
      </div>`;
  }

  function setupHTML() {
    const count = setupDraft.count;
    const mode = setupDraft.mode;
    const rows = [0, 1, 2, 3]
      .map((i) => setupPlayerRow(i, setupDraft.names[i] || I18n.defaultNames(lang)[i], count, mode))
      .join('');
    const backLabel = setupDraft.returnTo === 'welcome'
      ? L('回到门口', 'Back to the doorway')
      : setupDraft.returnTo === 'settlement'
        ? L('回到结算', 'Back to the settlement')
        : L('回到牌桌', 'Back to the table');
    const giftCount = count * 2 + 2;
    return `
      <div class="setup">
        <button class="modal-close" type="button" data-modal-close aria-label="${L('关闭设置', 'Close setup')}">${icon('close')}</button>
        <div class="setup__head">
          <p class="modal__eyebrow">SET THE TABLE</p>
          <h2 class="modal__title" id="modalTitle">${L('准备你的雪夜', 'Prepare your snow night')}</h2>
          <p class="modal__lead">${L('给每位玩家取个名字。同屏轮流，或让雪灵入座；雪礼、包装与先手都由开局随机决定。', 'Give everyone a name. Share one screen, or invite the Snow Spirits; gifts, wrapping and the starting player are all randomized.')}</p>
        </div>
        <form id="setupForm" novalidate>
          <div class="setup__block">
            <p class="setup__label"><span>${L('几位玩家', 'How many players')}</span><small>${L('默认 4 人', 'Default: 4')}</small></p>
            <div class="setup-count" role="group" aria-label="${L('选择玩家数量', 'Choose the number of players')}">
              ${[2, 3, 4].map((n) => `
                <button
                  class="setup-count__btn${n === count ? ' is-active' : ''}"
                  type="button"
                  data-modal-action="setCount"
                  data-count="${n}"
                  aria-pressed="${n === count}"
                ><strong>${n}</strong><span>${L('人', 'players')}</span></button>`).join('')}
            </div>
          </div>
          <div class="setup__block">
            <p class="setup__label"><span>${L('和谁一起玩', 'Who is playing')}</span><small>${L('雪灵默认温柔', 'Snow Spirits are gentle')}</small></p>
            <div class="setup-mode" role="group" aria-label="${L('选择游戏模式', 'Choose a game mode')}">
              <button
                class="setup-mode__btn${mode === 'ai' ? ' is-active' : ''}"
                type="button"
                data-modal-action="setMode"
                data-setup-mode="ai"
                aria-pressed="${mode === 'ai'}"
              >${icon('snow')}<span><strong>${L('挑战雪灵', 'Challenge the Snow Spirits')}</strong><small id="setupAiHint">${L(`你 + ${count - 1} 位雪灵`, `You + ${count - 1} Snow Spirits`)}</small></span></button>
              <button
                class="setup-mode__btn${mode === 'local' ? ' is-active' : ''}"
                type="button"
                data-modal-action="setMode"
                data-setup-mode="local"
                aria-pressed="${mode === 'local'}"
              >${icon('users')}<span><strong>${L('同屏轮流', 'Same-screen play')}</strong><small>${L('所有人共用一块屏幕', 'Everyone shares one screen')}</small></span></button>
            </div>
            <p class="setup-mode-note" id="setupModeNote">${icon('info')}<span>${esc(setupModeNote(mode))}</span></p>
          </div>
          <div class="setup__block">
            <p class="setup__label"><span>${L('围坐到炉边', 'Take a seat by the fire')}</span><small>${L('名字最多 10 个字', 'Up to 10 characters')}</small></p>
            <div class="setup-grid" id="setupPlayers">${rows}</div>
            <p class="setup-error" id="setupError" role="alert" hidden></p>
          </div>
          <div class="setup-summary" aria-live="polite">
            <div class="summary-cell"><span>${L('雪礼', 'Gifts')}</span><strong id="sumGifts">${L(`${giftCount} 件`, `${giftCount} gifts`)}</strong></div>
            <div class="summary-cell"><span>${L('回合', 'Rounds')}</span><strong>${L('8 回合', '8 rounds')}</strong></div>
            <div class="summary-cell"><span>${L('交换券', 'Coupons')}</span><strong>${L('每人 1 张', '1 each')}</strong></div>
            <div class="summary-cell"><span>${L('封存上限', 'Seal limit')}</span><strong>${L('每人 2 件', '2 each')}</strong></div>
          </div>
          <p class="setup-note">
            ${icon('info')}
            <span>${L('首回合的起始玩家随机抽取，之后每回合顺时针轮转一位。蜡烛共 8 段，燃尽即结算。', 'The first player is chosen at random; after that, the lead rotates clockwise each round. The candle has 8 segments; when it burns out, the game settles.')}</span>
          </p>
          <div class="setup__submit">
            <button class="btn btn--primary btn--large btn--block" type="submit">
              ${icon('flame')}<span>${L('点燃蜡烛 · 开始交换', 'Light the candle · Start exchanging')}</span>
            </button>
          </div>
          <div class="setup__back">
            <button class="btn btn--text" type="button" data-modal-close>
              ${icon('arrow-left')}<span>${backLabel}</span>
            </button>
          </div>
        </form>
      </div>`;
  }

  function openSetup(options) {
    const opts = options || {};
    const count = Math.max(2, Math.min(4, opts.count || lastConfig.playerCount || 4));
    const selectedMode = (opts.mode || lastConfig.mode) === 'local' ? 'local' : 'ai';
    const names = [0, 1, 2, 3].map((i) => {
      const supplied = opts.names && opts.names[i] ? opts.names[i] : I18n.defaultNames(lang)[i];
      return String(supplied).slice(0, 10);
    });
    setupDraft = { count, names, mode: selectedMode, returnTo: opts.returnTo || 'welcome' };

    let onDismiss = null;
    if (setupDraft.returnTo === 'welcome') {
      onDismiss = () => openWelcome();
    } else if (setupDraft.returnTo === 'settlement') {
      onDismiss = () => openSettlement();
    } else if (!state) {
      onDismiss = () => openWelcome();
    }

    showModal({
      html: setupHTML(),
      variant: 'setup',
      kind: 'setup',
      dismissible: true,
      onDismiss,
      focusSelector: '[data-setup-name="0"]',
      actions: {
        setCount: (event, button) => {
          readSetupNamesFromDom();
          setupDraft.count = Number(button.dataset.count);
          applySetupCountUI();
        },
        setMode: (event, button) => {
          readSetupNamesFromDom();
          setupDraft.mode = button.dataset.setupMode === 'local' ? 'local' : 'ai';
          applySetupModeUI();
        }
      }
    });
  }

  function readSetupNamesFromDom() {
    $$('[data-setup-name]', els.modalContent).forEach((input) => {
      const index = Number(input.dataset.setupName);
      setupDraft.names[index] = input.value;
    });
  }

  function applySetupCountUI() {
    const count = setupDraft.count;
    $$('[data-count]', els.modalContent).forEach((button) => {
      const isActive = Number(button.dataset.count) === count;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
    $$('[data-setup-row]', els.modalContent).forEach((row) => {
      const index = Number(row.dataset.setupRow);
      const isOff = index >= count;
      row.classList.toggle('is-off', isOff);
      const input = row.querySelector('input');
      if (input) input.disabled = isOff;
    });
    const giftSummary = $('#sumGifts', els.modalContent);
    if (giftSummary) {
      const gifts = count * 2 + 2;
      giftSummary.textContent = L(`${gifts} 件`, `${gifts} gifts`);
    }
    const aiHint = $('#setupAiHint', els.modalContent);
    if (aiHint) {
      const spirits = Math.max(0, count - 1);
      aiHint.textContent = L(`你 + ${spirits} 位雪灵`, `You + ${spirits} Snow Spirits`);
    }
    const error = $('#setupError', els.modalContent);
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }
  }

  function applySetupModeUI() {
    const mode = setupDraft.mode;
    $$('[data-setup-mode]', els.modalContent).forEach((button) => {
      const active = button.dataset.setupMode === mode;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $$('[data-setup-label]', els.modalContent).forEach((label) => {
      const index = Number(label.dataset.setupLabel);
      const text = setupPlayerLabel(index, mode);
      label.textContent = text;
      const input = label.closest('.setup-player__field');
      const fieldInput = input ? input.querySelector('input') : null;
      if (fieldInput) fieldInput.setAttribute('aria-label', L(`${text}的名字`, `Name for ${text}`));
    });
    const note = $('#setupModeNote span', els.modalContent);
    if (note) note.textContent = setupModeNote(mode);
    const error = $('#setupError', els.modalContent);
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }
  }

  function ruleSection(id, number, title, body) {
    return `
      <section class="rule-section" id="${id}">
        <h3><span class="rule-no">${number}</span>${title}</h3>
        ${body}
      </section>`;
  }

  function rulesHTML() {
    const setupTable = `
      <div class="rule-table-wrap">
        <table class="rule-table">
          <thead><tr><th>项目</th><th>默认值</th></tr></thead>
          <tbody>
            <tr><td>玩家数</td><td>4 人（本作可选 2–4 人）</td></tr>
            <tr><td>礼物数</td><td>玩家数 × 2 + 2；4 人局为 10 件</td></tr>
            <tr><td>蜡烛</td><td>8 回合</td></tr>
            <tr><td>初始交换券</td><td>每人 1 张</td></tr>
            <tr><td>每人最多封存</td><td>2 件</td></tr>
            <tr><td>包装概率</td><td>薄纸 60%（基础价值 1–8）；保温 40%（基础价值 1–6）</td></tr>
            <tr><td>融化节奏</td><td>薄纸每回合 −1；保温每满 2 个暴露回合 −1</td></tr>
            <tr><td>破损额外融化</td><td>每回合额外 −1</td></tr>
            <tr><td>完整未封存结算加成</td><td>每件 +1 神秘加成</td></tr>
          </tbody>
        </table>
      </div>`;

    return `
      <div class="rules">
        <div class="rules__head">
          <button class="modal-close" type="button" data-modal-close aria-label="关闭规则书">${icon('close')}</button>
          <p class="modal__eyebrow">THE RULEBOOK</p>
          <h2 class="modal__title" id="modalTitle">融雪交换 · 规则书</h2>
          <p class="modal__lead">一支蜡烛，八段光阴。拆开、交换、封存，或者只是抱紧一份还没拆的礼物。</p>
        </div>
        <div class="rules__body" id="rulesBody">
          <nav class="rules__toc" aria-label="规则目录">
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-basics">游戏是什么</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-setup">初始设置</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-record">礼物记录</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-turn">回合流程</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-actions">四种行动</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-melt">融化</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-safety">空手保底</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-scoring">结算与平局</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-ui">界面三个数</button>
          </nav>

          ${ruleSection('rule-basics', '01', '游戏是什么', `
            <p>礼物不是静态奖品，而是会融化的“雪礼”。每个行动轮次，你只能在四件事里选一件：<strong>拆新、拆开看、交换、封存</strong>。</p>
            <ul>
              <li><strong>完整礼物</strong>不融化；结算时若仍完整且未封存，额外 <strong>+1 神秘加成</strong>。但完整礼物可被盲偷。</li>
              <li><strong>拆开礼物</strong>会公开价值，并开始融化。</li>
              <li>被偷两次会变<strong>破损</strong>：价值公开并加速融化（每回合额外 −1）。</li>
              <li><strong>封存</strong>才能锁定价值；封存后不能再交换、不可被偷、不可撤销，也不给神秘加成。</li>
              <li>偷礼物要支付 <strong>1 张交换券</strong>；被偷的人获得 <strong>1 张交换券</strong>。</li>
            </ul>
            <p>蜡烛烧完立即结算，总分最高者获胜。本局不启用“每名玩家每回合最多被偷 1 次”的可选规则。</p>
            <div class="rule-callout rule-callout--frost"><strong>雪灵：</strong>在“挑战雪灵”模式中，其余座位由雪灵自动操作。雪灵只使用公开信息，不会读取完整礼物的真实基础价值；默认性格“温柔”，会偶尔失手，也更愿意彼此切磋，不会专门围猎你。</div>
          `)}

          ${ruleSection('rule-setup', '02', '初始设置', `
            ${setupTable}
            <p>每件礼物的包装类型与基础价值在开局时随机生成。<strong>基础价值隐藏</strong>，只有拆开、破损或封存时公开。包装类型（薄纸／保温）从开局起可见。</p>
            <p>首回合的起始玩家随机决定，之后每回合顺时针轮转一位。每一回合包含所有玩家各一次行动。</p>
          `)}

          ${ruleSection('rule-record', '03', '每件礼物记录什么', `
            <p>每件礼物记录四项：<strong>包装类型、状态、被偷次数、暴露回合数</strong>。</p>
            <ul>
              <li>状态为：完整／拆开／破损／封存。</li>
              <li>被偷次数记在礼物上，<strong>不因换手清零</strong>。</li>
              <li>暴露回合数也记在礼物上，<strong>不因换手清零</strong>。</li>
              <li>完整礼物暴露回合数为 0；封存后不再增加暴露回合。</li>
              <li>封存礼物不可被偷、不可再交换、不可撤销。</li>
            </ul>
            <div class="rule-callout rule-callout--frost"><strong>记住：</strong>礼物会换主人，但“被偷过几次”和“暴露了多久”都跟着礼物走。</div>
          `)}

          ${ruleSection('rule-turn', '04', '回合流程', `
            <p>每一回合，从起始玩家开始，所有玩家按顺时针依次行动一次。轮到你时，你只能做一个行动；所有玩家都行动完毕后，统一进入回合末。</p>
            <div class="rule-flow">
              <div class="rule-step"><b>STEP 1</b><span>轮到你时，先检查空手保底</span></div>
              <div class="rule-step"><b>STEP 2</b><span>声明一个行动，检查合法性，立即生效</span></div>
              <div class="rule-step"><b>STEP 3</b><span>全员行动后，回合末融化一次</span></div>
              <div class="rule-step"><b>STEP 4</b><span>蜡烛下降一截</span></div>
              <div class="rule-step"><b>STEP 5</b><span>降到 0 立即结算，不再额外融化</span></div>
            </div>
            <p>最后一回合只执行一次回合末融化，然后蜡烛降到 0 并结算。</p>
            <p>空手保底触发时，跳过行动但仍完成这一位玩家的行动轮次；所有玩家行动结束后，照常融化与降低蜡烛。</p>
          `)}

          ${ruleSection('rule-actions', '05', '四种行动', `
            <div class="rule-actions">
              <div class="rule-action">
                <p class="rule-action__title">${icon('gift')}拆新</p>
                <p>从雪堆拿一件完整礼物，不揭示价值。它成为你的未封存礼物，状态仍为完整；礼物堆为空时不能拆新。</p>
              </div>
              <div class="rule-action">
                <p class="rule-action__title">${icon('eye')}拆开看</p>
                <p>选自己一件完整礼物，揭示基础价值，状态变为拆开。该礼物当回合暴露回合为 0，当回合末不融化；不需要交换券。</p>
              </div>
              <div class="rule-action">
                <p class="rule-action__title">${icon('swap')}交换</p>
                <p>支付 1 张交换券，拿走其他玩家一件未封存礼物，被偷者获得 1 张交换券。不能偷自己，不能偷封存礼物。</p>
              </div>
              <div class="rule-action">
                <p class="rule-action__title">${icon('seal')}封存</p>
                <p>选自己一件未封存礼物，且自己封存数少于 2 件。揭示并锁定当前价值，移出可偷区，不可撤销。</p>
              </div>
            </div>
            <h4>被偷礼物怎么变</h4>
            <ul>
              <li>被偷次数 +1；状态和暴露回合数保持，不因换手清零。</li>
              <li>被偷次数达到 2 次时，无论当前是完整还是拆开，立即变破损并公开价值。</li>
              <li>被偷次数为 1 次时状态不变：完整仍完整，拆开仍拆开。</li>
              <li>破损礼物再被偷：次数继续 +1，状态仍为破损，价值保持公开；破损额外融化始终每回合 −1，不叠加。</li>
            </ul>
            <div class="rule-callout"><strong>完整封存：</strong>揭示基础价值并锁定，不保留神秘加成；完整封存不算暴露，不进入融化计时，当回合末不融化。</div>
          `)}

          ${ruleSection('rule-melt', '06', '融化规则', `
            <p>完整礼物不融化；封存礼物不融化。只有未封存的拆开／破损礼物会融化。</p>
            <ol>
              <li>未封存的拆开／破损礼物暴露回合 +1。
                <br>例外：拆开看当回合的礼物保持 0；完整礼物转破损当回合的礼物保持 0。</li>
              <li>按新的暴露回合数计算包装融化：薄纸每暴露回合 −1；保温每满 2 个暴露回合 −1（2、4、6……）。</li>
              <li>破损礼物再额外 −1。</li>
              <li>最低降到 0，不出现负分。</li>
            </ol>
            <h4>特殊情形</h4>
            <ul>
              <li><strong>拆开看当回合：</strong>暴露回合 = 0，当回合末不融化；下一回合末才开始计暴露。</li>
              <li><strong>完整转破损当回合：</strong>暴露保持 0，包装不融化，仅结算破损额外 −1；从下一回合末起，按包装类型和暴露回合正常融化，再加破损额外 −1。</li>
              <li><strong>拆开转破损当回合：</strong>不享受“保持 0”例外，沿用原暴露回合数，回合末正常 +1，按新暴露回合算包装融化，再加破损额外 −1。</li>
            </ul>
            <div class="rule-callout rule-callout--frost"><strong>换手不清零：</strong>被偷后，暴露回合数照旧保留；轮到回合末该融化时仍正常融化。</div>
          `)}

          ${ruleSection('rule-safety', '07', '空手保底', `
            <p>轮到你时，若同时满足以下三项：</p>
            <ul>
              <li>礼物堆为空；</li>
              <li>你没有未封存礼物（没有礼物，或只有已封存礼物）；</li>
              <li>并且满足以下两种情形之一：<strong>你没有交换券</strong>；或 <strong>其他玩家没有未封存礼物（没有可偷目标）</strong>。</li>
            </ul>
            <p>则你获得 <strong>1 张交换券</strong>，跳过本次行动。跳过仍算完成这一轮行动；所有玩家行动结束后照常融化与降低蜡烛。</p>
            <p>本回合获得的券不能立刻使用，因为行动已经跳过；下回合可用。若下回合再次满足条件，可再次触发。保底只防卡死，不防针对。</p>
            <div class="rule-callout rule-callout--frost"><strong>边界保护：</strong>若轮到你时四种行动全部不可用（只会出现在封存已满 2 件、剩余未封存礼物都已拆开或破损、礼物堆为空且无券或无目标时），本局会自动跳过本次行动且不发券，其余流程不变。</div>
          `)}

          ${ruleSection('rule-scoring', '08', '结算与平局', `
            <p>蜡烛到 0 后立即结算：</p>
            <div class="rule-callout"><strong>总分</strong> ＝ 封存礼物价值 ＋ 手中未封存礼物当前价值 ＋ 完整且未封存礼物的神秘加成（每件 +1）。<br>交换券不计分。</div>
            <p>总分最高者胜。平局依次比较：</p>
            <ol>
              <li>结算时“完整且未封存”的礼物数量；</li>
              <li>封存件数；</li>
              <li>仍平则随机决定胜者。</li>
            </ol>
            <p>完整封存揭示并锁定基础价值，但不保留 +1；完整未封存到结算时，揭示基础价值并计入总分，再额外 +1。</p>
          `)}

          ${ruleSection('rule-ui', '09', '界面上三个关键数', `
            <p>界面把需要心算的东西缩成三个数：</p>
            <ul>
              <li><strong>剩余回合</strong>：蜡烛的段数。</li>
              <li><strong>每件未封存礼物的“下回合预计融化”</strong>：完整显示“不融化”；拆开／破损按当前暴露、包装节奏和破损额外项预估损失；封存显示“已锁定，不融化”。</li>
              <li><strong>暴露回合数</strong>：拆开看当回合显示 0；封存后显示冻结。</li>
            </ul>
            <p>保温在未到节点的回合会显示 0；价值已经融尽时也显示 0。每张礼物卡还会显示包装、被偷次数和当前价值。</p>
            <div class="rule-callout"><strong>“下回合”怎么读：</strong>指按照当前暴露、包装与破损状态，经过下一个回合末的融化步骤预计损失的点数；它已经计入薄纸／保温节奏与破损额外 −1。本回合刚拆开或刚破损的礼物，其当回合免融例外仍以事件记录为准，卡面显示的是下一回合的预期。</div>
          `)}

          <div class="rules__foot">
            <p>五步结算顺序 · 四种行动 · 空手保底 · 三个界面数<br>《融雪交换》是一条会融化的圣诞规则。</p>
            <button class="btn btn--primary rules-close" type="button" data-modal-close>记住了</button>
          </div>
        </div>
      </div>`;
  }

  function rulesHTML_EN() {
    const setupTable = `
      <div class="rule-table-wrap">
        <table class="rule-table">
          <thead><tr><th>Item</th><th>Default</th></tr></thead>
          <tbody>
            <tr><td>Players</td><td>4 (this edition supports 2–4)</td></tr>
            <tr><td>Gifts</td><td>players × 2 + 2; 10 in a 4-player game</td></tr>
            <tr><td>Candle</td><td>8 rounds</td></tr>
            <tr><td>Starting coupons</td><td>1 per player</td></tr>
            <tr><td>Seal limit</td><td>2 per player</td></tr>
            <tr><td>Packaging odds</td><td>Thin paper 60% (base value 1–8); Thermal 40% (base value 1–6)</td></tr>
            <tr><td>Melt rate</td><td>Thin paper −1 per round; Thermal −1 for every 2 exposure rounds</td></tr>
            <tr><td>Extra damage melt</td><td>−1 per round</td></tr>
            <tr><td>Intact-unsealed bonus</td><td>+1 mystery each at settlement</td></tr>
          </tbody>
        </table>
      </div>`;

    return `
      <div class="rules">
        <div class="rules__head">
          <button class="modal-close" type="button" data-modal-close aria-label="Close the rulebook">${icon('close')}</button>
          <p class="modal__eyebrow">THE RULEBOOK</p>
          <h2 class="modal__title" id="modalTitle">Snowmelt Swap · Rulebook</h2>
          <p class="modal__lead">One candle, eight rounds. Open, swap, seal — or simply hold on to a gift you have not opened yet.</p>
        </div>
        <div class="rules__body" id="rulesBody">
          <nav class="rules__toc" aria-label="Rulebook contents">
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-basics">The game</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-setup">Setup</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-record">Gift records</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-turn">Round flow</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-actions">Four actions</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-melt">Melting</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-safety">Empty-Hand Safety</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-scoring">Scoring & ties</button>
            <button type="button" class="rule-jump" data-modal-action="jump" data-rule-jump="rule-ui">Three numbers</button>
          </nav>

          ${ruleSection('rule-basics', '01', 'The game', `
            <p>Gifts are not static prizes; they are snow gifts that melt. On each action turn you may do only one of four things: <strong>Draw, Open, Swap, Seal</strong>.</p>
            <ul>
              <li><strong>Intact gifts</strong> do not melt. If they are still intact and unsealed at settlement, each gives a <strong>+1 mystery bonus</strong>. But intact gifts can be taken blind.</li>
              <li><strong>Opening a gift</strong> reveals its value and starts it melting.</li>
              <li>The second theft makes a gift <strong>Damaged</strong>: its value becomes public and it melts faster (an extra −1 per round).</li>
              <li><strong>Sealing</strong> is the only way to lock a value. A sealed gift cannot be swapped, stolen, or unsealed, and gives no mystery bonus.</li>
              <li>Taking a gift costs <strong>1 coupon</strong>; the player who loses it gains <strong>1 coupon</strong>.</li>
            </ul>
            <p>When the candle burns out, the game settles immediately; the highest total wins. The optional “at most one theft per player per round” rule is not used.</p>
            <div class="rule-callout rule-callout--frost"><strong>Snow Spirits:</strong> in “Challenge the Snow Spirits” mode, every other seat is played automatically. They only use public information and never see an intact gift’s true base value. Their default nature is “gentle”: they sometimes slip up, prefer trading among themselves, and do not gang up on you.</div>
          `)}

          ${ruleSection('rule-setup', '02', 'Setup', `
            ${setupTable}
            <p>Each gift’s packaging and base value are randomized at the start. <strong>Base values are hidden</strong> until the gift is opened, damaged, or sealed. Packaging (Thin paper / Thermal) is visible from the beginning.</p>
            <p>The first player is random; the lead then rotates clockwise each round. Each round, every player acts once.</p>
          `)}

          ${ruleSection('rule-record', '03', 'What each gift records', `
            <p>Every gift records four things: <strong>packaging, status, theft count, exposure rounds</strong>.</p>
            <ul>
              <li>Statuses: Intact / Opened / Damaged / Sealed.</li>
              <li>The theft count is stored on the gift and <strong>does not reset when it changes hands</strong>.</li>
              <li>Exposure rounds are also stored on the gift and <strong>do not reset when it changes hands</strong>.</li>
              <li>Intact gifts have 0 exposure rounds; sealing stops exposure from increasing.</li>
              <li>Sealed gifts cannot be stolen, swapped, or unsealed.</li>
            </ul>
            <div class="rule-callout rule-callout--frost"><strong>Remember:</strong> a gift can change hands, but “how many times it was taken” and “how long it was exposed” follow the gift.</div>
          `)}

          ${ruleSection('rule-turn', '04', 'Round flow', `
            <p>Each round begins with the starting player, and all players act once clockwise. On your turn you take one action. After everyone has acted, the end-of-round phase begins.</p>
            <div class="rule-flow">
              <div class="rule-step"><b>STEP 1</b><span>At the start of your turn, check Empty-Hand Safety</span></div>
              <div class="rule-step"><b>STEP 2</b><span>Declare one action; validate it and apply it immediately</span></div>
              <div class="rule-step"><b>STEP 3</b><span>After everyone acts, melt once at round end</span></div>
              <div class="rule-step"><b>STEP 4</b><span>The candle drops by one</span></div>
              <div class="rule-step"><b>STEP 5</b><span>At 0, settle immediately with no extra melt</span></div>
            </div>
            <p>On the final round, do the end-of-round melt once, then the candle drops to 0 and the game settles.</p>
            <p>If Empty-Hand Safety triggers, the action is skipped but still counts as that player’s action; after all players have acted, melting and the candle proceed as usual.</p>
          `)}

          ${ruleSection('rule-actions', '05', 'The four actions', `
            <div class="rule-actions">
              <div class="rule-action">
                <p class="rule-action__title">${icon('gift')}Draw</p>
                <p>Take one intact gift from the pile without revealing its value. It becomes your unsealed gift and stays intact. You cannot draw when the pile is empty.</p>
              </div>
              <div class="rule-action">
                <p class="rule-action__title">${icon('eye')}Open</p>
                <p>Choose one of your intact gifts; reveal its base value and change its status to Opened. It has 0 exposure this round and does not melt at this round’s end. It costs no coupon.</p>
              </div>
              <div class="rule-action">
                <p class="rule-action__title">${icon('swap')}Swap</p>
                <p>Pay 1 coupon to take another player’s unsealed gift. The player who lost it gains 1 coupon. You cannot take your own gift or a sealed gift.</p>
              </div>
              <div class="rule-action">
                <p class="rule-action__title">${icon('seal')}Seal</p>
                <p>Choose one of your unsealed gifts while you have fewer than 2 sealed. Reveal and lock its current value, remove it from the stealable area, and remember it cannot be undone.</p>
              </div>
            </div>
            <h4>How a stolen gift changes</h4>
            <ul>
              <li>The theft count goes up by 1; status and exposure rounds stay as they are and do not reset when the gift changes hands.</li>
              <li>When the theft count reaches 2, the gift becomes Damaged immediately whether it was Intact or Opened, and its value becomes public.</li>
              <li>At theft count 1, nothing changes: intact stays Intact, opened stays Opened.</li>
              <li>Stealing a Damaged gift raises the count again; it stays Damaged and its value stays public. The extra damage melt is always −1 per round and does not stack.</li>
            </ul>
            <div class="rule-callout"><strong>Intact seal:</strong> reveals and locks the base value without the mystery bonus. An intact sealed gift is not exposed, does not enter the melt timer, and does not melt at the end of that round.</div>
          `)}

          ${ruleSection('rule-melt', '06', 'Melting rules', `
            <p>Intact gifts do not melt; sealed gifts do not melt. Only unsealed Opened or Damaged gifts melt.</p>
            <ol>
              <li>Unsealed Opened or Damaged gifts gain 1 exposure round.
                <br>Exceptions: a gift opened this round stays at 0; a gift that went from Intact to Damaged this round stays at 0.</li>
              <li>Packaging melt uses the new exposure count: Thin paper −1 for every exposure round; Thermal −1 for every 2 exposure rounds (2, 4, 6…).</li>
              <li>Damaged gifts take another −1.</li>
              <li>Values stop at 0; never below.</li>
            </ol>
            <h4>Special cases</h4>
            <ul>
              <li><strong>The round it is opened:</strong> exposure = 0, and it does not melt at that round’s end; exposure starts at the end of the next round.</li>
              <li><strong>The round it goes from Intact to Damaged:</strong> exposure stays 0, packaging does not melt, and only the extra −1 damage melt applies. From the end of the next round, packaging and exposure melt normally, plus the extra −1.</li>
              <li><strong>The round it goes from Opened to Damaged:</strong> the “stays at 0” exception does not apply. It keeps its old exposure, gains 1 at round end, melts according to its new exposure, and takes the extra −1.</li>
            </ul>
            <div class="rule-callout rule-callout--frost"><strong>No reset on theft:</strong> after a gift is taken, its exposure rounds remain; when the end-of-round melt arrives, it melts as usual.</div>
          `)}

          ${ruleSection('rule-safety', '07', 'Empty-Hand Safety', `
            <p>When your turn begins, if all three of these are true:</p>
            <ul>
              <li>the gift pile is empty;</li>
              <li>you have no unsealed gifts (none at all, or only sealed ones);</li>
              <li>and either <strong>you have no coupon</strong> or <strong>no other player has an unsealed gift</strong> (no target);</li>
            </ul>
            <p>then you gain <strong>1 coupon</strong> and skip the action. The skip still counts as your action; after everyone acts, melting and the candle proceed as usual.</p>
            <p>The coupon cannot be used immediately because the action has already been skipped; it can be used next round. If the conditions are met again next round, it can trigger again. Safety only prevents a deadlock, not targeting.</p>
            <div class="rule-callout rule-callout--frost"><strong>Boundary protection:</strong> if all four actions are unavailable at the start of your turn (only possible with 2 sealed, all remaining unsealed gifts already Opened or Damaged, an empty pile, and no coupon or target), the game automatically skips this action without granting a coupon; everything else proceeds as usual.</div>
          `)}

          ${ruleSection('rule-scoring', '08', 'Scoring and ties', `
            <p>When the candle reaches 0, the game settles immediately:</p>
            <div class="rule-callout"><strong>Total</strong> = value of sealed gifts + current value of unsealed gifts in hand + mystery bonus for every intact and unsealed gift (+1 each).<br>Coupons do not count.</div>
            <p>The highest total wins. Ties are broken in this order:</p>
            <ol>
              <li>number of gifts that are intact and unsealed at settlement;</li>
              <li>number of sealed gifts;</li>
              <li>if still tied, the winner is chosen at random.</li>
            </ol>
            <p>An intact sealed gift reveals and locks its base value but does not keep the +1. An intact unsealed gift reveals its base value at settlement, adds it to the total, and then adds +1.</p>
          `)}

          ${ruleSection('rule-ui', '09', 'The three key numbers on screen', `
            <p>The interface reduces the mental math to three numbers:</p>
            <ul>
              <li><strong>Rounds left:</strong> the remaining candle segments.</li>
              <li><strong>“Projected melt next round” on each unsealed gift:</strong> intact gifts show “No melt”; Opened or Damaged gifts estimate the loss from current exposure, packaging rhythm, and the extra damage. Sealed gifts show “Locked”.</li>
              <li><strong>Exposure rounds:</strong> 0 on the round a gift is opened; “frozen” after sealing.</li>
            </ul>
            <p>Thermal packaging shows 0 when it has not reached its threshold; a fully melted gift also shows 0. Each gift card also shows packaging, theft count, and current value.</p>
            <div class="rule-callout"><strong>How to read “Next round”:</strong> it is the projected loss after the melt step at the end of the next round, using current exposure, packaging, and damage state. It already includes Thin paper / Thermal rhythm and the extra −1 from damage. For a gift opened or damaged this round, the current-round exception is still governed by the event log; the card shows the next round’s projection.</div>
          `)}

          <div class="rules__foot">
            <p>Five-step settlement · Four actions · Empty-Hand Safety · Three UI numbers<br>Snowmelt Swap is a Christmas rulebook that melts.</p>
            <button class="btn btn--primary rules-close" type="button" data-modal-close>Got it</button>
          </div>
        </div>
      </div>`;
  }

  function openRules(returnTo) {
    const fromWelcome = returnTo === 'welcome';
    showModal({
      html: lang === 'en' ? rulesHTML_EN() : rulesHTML(),
      variant: 'rules',
      kind: 'rules',
      dismissible: true,
      onDismiss: fromWelcome ? () => openWelcome() : null,
      focusSelector: '.rules__head .modal-close',
      actions: {
        jump: (event, button) => {
          const target = $(`#${button.dataset.ruleJump}`, els.modalContent);
          const body = $('#rulesBody', els.modalContent);
          if (target && body) {
            const targetTop = target.getBoundingClientRect().top;
            const bodyTop = body.getBoundingClientRect().top;
            const top = body.scrollTop + (targetTop - bodyTop) - 8;
            body.scrollTo({
              top,
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
            });
          }
        }
      }
    });
  }

  function openRestartConfirm() {
    if (!state || busy || aiThinking) return;
    showModal({
      html: `
        <div class="confirm">
          <button class="modal-close" type="button" data-modal-close aria-label="${L('关闭', 'Close')}">${icon('close')}</button>
          <div class="confirm__icon">${icon('restart')}</div>
          <p class="modal__eyebrow">A FRESH EVENING</p>
          <h2 class="modal__title" id="modalTitle">${L('重新开局？', 'Start over?')}</h2>
          <p class="modal__lead">${L('当前回合、雪礼和交换券都会清空；新一局的雪礼、包装和先手会重新随机。', 'The current round, gifts, and coupons will be cleared. A new game will reroll the gifts, wrapping, and starting player.')}</p>
          <div class="modal-actions">
            <button class="btn btn--ghost" type="button" data-modal-close>${L('保留当前对局', 'Keep this game')}</button>
            <button class="btn btn--primary" type="button" data-modal-action="confirm">${L('重新设置', 'Set up a new game')}</button>
          </div>
        </div>`,
      variant: 'confirm',
      kind: 'confirm',
      dismissible: true,
      focusSelector: '[data-modal-action="confirm"]',
      actions: {
        confirm: () => {
          closeModal({ restoreFocus: false });
          openSetup({
            count: lastConfig.playerCount,
            names: lastConfig.names,
            mode: lastConfig.mode,
            returnTo: 'game'
          });
        }
      }
    });
  }

  /* ============================================================
   * 开始一局
   * ========================================================== */

  function startGameFromSetup() {
    if (!modal.open || modal.kind !== 'setup') return;
    readSetupNamesFromDom();

    const count = setupDraft.count;
    const names = [];
    for (let i = 0; i < count; i += 1) {
      const input = $(`[data-setup-name="${i}"]`, els.modalContent);
      const raw = input ? input.value.trim() : '';
      names.push(Array.from(raw || I18n.defaultNames(lang)[i]).slice(0, 10).join(''));
    }

    const normalized = names.map((name) => name.toLocaleLowerCase());
    const duplicateIndex = normalized.findIndex((name, index) => normalized.indexOf(name) !== index);
    if (duplicateIndex !== -1) {
      const error = $('#setupError', els.modalContent);
      if (error) {
        error.hidden = false;
        error.textContent = L(
          '每位玩家都需要一个不同的名字。给其中一位换一个称呼吧。',
          'Every player needs a different name. Try giving one of them another nickname.'
        );
      }
      const input = $(`[data-setup-name="${duplicateIndex}"]`, els.modalContent);
      if (input) {
        input.focus({ preventScroll: true });
        input.select();
      }
      return;
    }

    const error = $('#setupError', els.modalContent);
    if (error) error.hidden = true;

    const mode = setupDraft.mode === 'local' ? 'local' : 'ai';
    lastConfig = { playerCount: count, names: names.slice(), mode };
    startNewGame(count, names, mode);
  }

  function clearAiTimer() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
  }

  function clearTransitionTimers() {
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    clearAiTimer();
    aiThinking = false;
  }

  function startNewGame(playerCount, names, mode) {
    clearTransitionTimers();
    clearToastStacks();
    tutorialMode = false;
    gameMeta = freshGameMeta();
    aiSeats = mode === 'ai'
      ? new Set(Array.from({ length: playerCount }, (_, index) => index).filter((index) => index !== 0))
      : new Set();
    busy = false;
    armedAction = null;
    pendingAction = null;
    lastLogCount = -1;

    state = E.createGame({ playerCount, names, rng: Math.random });
    E.beginTurn(state);
    gameStarted = true;
    closeAllConfetti();

    els.app.hidden = false;
    els.app.inert = false;
    renderAll({ forceLogScroll: true });
    closeModal({ restoreFocus: false });
    window.scrollTo(0, 0);

    const starter = state.players[state.roundStart];
    const starterSuffix = playerIsAi(starter.id) ? L('（雪灵）', ' (Snow Spirit)') : '';
    setTimeout(() => {
      if (state) {
        showToast(
          L(`第 1 回合 · 由 ${starter.name}${starterSuffix} 先手`, `Round 1 · ${starter.name}${starterSuffix} goes first`),
          'snow',
          3200
        );
      }
    }, 260);
    handleTurnStart();
  }

  function startTutorial() {
    clearTransitionTimers();
    clearToastStacks();
    tutorialMode = true;
    gameMeta = freshGameMeta();
    aiSeats = new Set([1]);
    busy = false;
    armedAction = null;
    pendingAction = null;
    lastLogCount = -1;
    state = E.createGame({
      playerCount: 2,
      names: [L('你', 'You'), L('雪灵老师', 'Teacher')],
      startPlayer: 0,
      rng: Math.random
    });
    state.totalRounds = TUTORIAL_ROUNDS;
    state.roundsLeft = TUTORIAL_ROUNDS;
    // 小课是特别准备的一局：让你亲手拆到一件高分雪礼，老师只拿小分值雪礼。
    // 这样第一次结算时更容易得到正反馈；正式对局的数值仍完全随机。
    const highGiftId = state.pile[0];
    for (const gift of state.gifts) {
      if (gift.id === highGiftId) {
        gift.packaging = 'thin';
        gift.baseValue = 8;
        gift.value = 8;
      } else {
        gift.baseValue = 1;
        gift.value = 1;
      }
    }
    E.beginTurn(state);
    gameStarted = true;
    closeAllConfetti();
    els.app.hidden = false;
    els.app.inert = false;
    renderAll({ forceLogScroll: true });
    closeModal({ restoreFocus: false });
    window.scrollTo(0, 0);
    setTimeout(() => {
      if (tutorialMode && state) {
        showToast(L('雪夜小课 · 4 回合，跟着上方提示走', 'Snow Night lesson · 4 rounds. Follow the guide above.'), 'sparkle', 3200);
      }
    }, 240);
    handleTurnStart();
  }

  function exitTutorial() {
    if (!tutorialMode) return;
    clearTransitionTimers();
    clearToastStacks();
    tutorialMode = false;
    state = null;
    gameStarted = false;
    aiSeats = new Set();
    busy = false;
    armedAction = null;
    pendingAction = null;
    closeAllConfetti();
    if (modal.open) closeModal({ restoreFocus: false });
    els.app.inert = false;
    els.app.hidden = true;
    openWelcome();
  }

  function leaveTutorialForSetup() {
    if (!tutorialMode) return;
    clearTransitionTimers();
    clearToastStacks();
    tutorialMode = false;
    state = null;
    gameStarted = false;
    aiSeats = new Set();
    busy = false;
    armedAction = null;
    pendingAction = null;
    closeAllConfetti();
    els.app.inert = false;
    els.app.hidden = true;
    openSetup({
      count: lastConfig.playerCount,
      names: lastConfig.names,
      mode: lastConfig.mode,
      returnTo: 'welcome'
    });
  }

  function tutorialRequiredAction() {
    if (!tutorialMode || !state || state.phase !== 'await' || state.active !== 0) return null;
    const index = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, state.round - 1));
    return TUTORIAL_STEPS[index].action;
  }

  /* ============================================================
   * 回合推进与触发弹窗
   * ========================================================== */

  function scheduleAdvance(delay) {
    clearTransitionTimers();
    advanceTimer = setTimeout(() => {
      advanceTimer = null;
      runAdvance();
    }, delay);
  }

  function firstLegalMove() {
    const legal = E.legalActions(state, state.active);
    for (const action of ACTION_ORDER) {
      if (!legal[action] || !legal[action].ok) continue;
      if (action === 'draw') return { action, giftId: null };
      const ids = E.eligibleGiftIds(state, state.active, action);
      if (ids.length) return { action, giftId: ids[0] };
    }
    return null;
  }

  function aiCallName(player) {
    if (lang === 'en') {
      return player.name.startsWith('Snow Spirit') ? player.name : `Snow Spirit ${player.name}`;
    }
    return player.name.startsWith('雪灵') ? player.name : `雪灵 ${player.name}`;
  }

  function aiActionSummary(player, action, gift, beforeOwnerName) {
    if (!gift) return '';
    const prefix = aiCallName(player);
    const name = giftName(gift);
    if (action === 'draw') {
      return L(`${prefix} 拆新，取走「${name}」`, `${prefix} draws “${name}” from the pile`);
    }
    if (action === 'open') {
      return L(`${prefix} 拆开「${name}」：${gift.value} 分`, `${prefix} opens “${name}”: ${gift.value} pts`);
    }
    if (action === 'seal') {
      return L(`${prefix} 封存「${name}」：锁定 ${gift.value} 分`, `${prefix} seals “${name}”: locks ${gift.value} pts`);
    }
    if (action === 'swap') {
      return L(
        `${prefix} 换走 ${beforeOwnerName || '别人'} 的「${name}」`,
        `${prefix} takes “${name}” from ${beforeOwnerName || 'someone else'}`
      );
    }
    return '';
  }

  function performAiTurn() {
    aiTimer = null;
    aiThinking = false;
    if (!state || state.gameOver || state.phase !== 'await' || modal.open || !activeIsAi()) {
      renderAll();
      return;
    }

    const player = activePlayer();
    let move;
    if (tutorialMode) {
      const teacherLegal = E.legalActions(state, state.active);
      move = teacherLegal.draw && teacherLegal.draw.ok ? { action: 'draw', giftId: null } : firstLegalMove();
    } else {
      move = SnowAI.chooseMove(state, {
        rng: Math.random,
        humanId: 0,
        role: 'ai',
        preset: 'gentle'
      });
    }
    let beforeOwnerName = '';
    let result = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!move) move = firstLegalMove();
      if (!move) break;
      if (move.action === 'swap') {
        const target = E.getGift(state, move.giftId);
        beforeOwnerName = target && state.players[target.owner]
          ? state.players[target.owner].name
          : '';
      }
      result = E.applyAction(state, move.action, move.giftId);
      if (result.ok) break;
      move = null;
    }

    if (!result || !result.ok) {
      // 理论上不会发生；如果真的没有行动可做，给雪灵一个跳过保护，避免卡住整局。
      busy = true;
      renderAll();
      scheduleAdvance(420);
      return;
    }

    busy = true;
    armedAction = null;
    const gift = result.giftId ? E.getGift(state, result.giftId) : null;
    const summary = aiActionSummary(player, move.action, gift, beforeOwnerName);
    renderAll({ pulseGiftId: result.giftId });
    if (summary) showToast(summary, 'snow', 2200);
    scheduleAdvance(AI_ACTION_DELAY_MS);
  }

  function beginAiThinking() {
    if (!state || state.gameOver || state.phase !== 'await' || modal.open || !activeIsAi()) return;
    clearAiTimer();
    aiThinking = true;
    busy = false;
    renderAll();
    aiTimer = setTimeout(() => {
      performAiTurn();
    }, AI_THINK_MS);
  }

  function handleTurnStart() {
    if (!state || modal.open) return;
    clearAiTimer();
    aiThinking = false;

    if (state.gameOver) {
      renderAll();
      openSettlement();
      return;
    }

    if (state.phase === 'await') {
      if (activeIsAi()) beginAiThinking();
      else focusDock();
      return;
    }

    if (state.phase === 'safety' || state.phase === 'blocked') {
      if (activeIsAi()) {
        const player = activePlayer();
        if (state.phase === 'safety') {
          showToast(L(
            `${aiCallName(player)} 触发空手保底，获得 1 张交换券并跳过行动`,
            `${aiCallName(player)} triggers Empty-Hand Safety, gains 1 coupon and skips the action.`
          ), 'ticket', 2400);
        } else {
          showToast(L(
            `${aiCallName(player)} 没有可执行的行动，跳过本次行动`,
            `${aiCallName(player)} has no legal action and skips this turn.`
          ), 'snow', 2200);
        }
        busy = true;
        renderAll();
        scheduleAdvance(AI_SKIP_MS);
      } else if (state.phase === 'safety') {
        if (!tutorialMode) unlockAchievement('safety-net');
        openSafetyModal();
      } else {
        openBlockedModal();
      }
      return;
    }

    if (state.phase === 'done') openSettlement();
  }

  function runAdvance() {
    if (!state) return;
    const roundBefore = state.round;
    const result = E.advanceTurn(state, { rng: Math.random });
    busy = false;
    aiThinking = false;
    renderAll({ forceLogScroll: true });

    if (result.settled) {
      openSettlement();
      return;
    }

    if (result.roundEnded) {
      showToast(
        L(`第 ${roundBefore} 回合结束 · 蜡烛还剩 ${state.roundsLeft} 回合`, `Round ${roundBefore} ends · ${state.roundsLeft} rounds left on the candle`),
        'flame',
        2800
      );
    }

    handleTurnStart();
  }

  function focusDock() {
    if (!state || modal.open || aiThinking) return;
    if (!state.gameOver && activeIsAi()) return;
    requestAnimationFrame(() => {
      const target = $('.action-btn:not([disabled])', els.dock) || $('[data-ui="view-settlement"]', els.dock);
      if (target) target.focus({ preventScroll: true });
    });
  }

  function continueAfterTrigger() {
    if (busy) return;
    if (!state || (state.phase !== 'safety' && state.phase !== 'blocked')) return;
    closeModal({ restoreFocus: false });
    busy = true;
    renderAll();
    scheduleAdvance(260);
  }

  function safetyHTML() {
    const player = activePlayer();
    return `
      <div class="safety">
        <div class="safety__icon">${icon('ticket')}</div>
        <p class="modal__eyebrow">EMPTY-HANDED SAFETY</p>
        <h2 class="modal__title" id="modalTitle">${L('空手保底触发', 'Empty-Hand Safety triggered')}</h2>
        <div class="safety__who">${token(player.id)}<b>${esc(player.name)}</b><span>${L('获得 1 张交换券', 'gains 1 coupon')}</span></div>
        <div class="safety__reason">
          <p>${L('礼物堆已空，你手里没有未封存的礼物，而且没有可用的交换券或可偷目标。系统已经补给你一张交换券。', 'The gift pile is empty, you have no unsealed gifts, and you either have no coupon or no target to take. The snow has granted you one coupon.')}</p>
          <ul>
            <li>${L('本次行动跳过；你获得 1 张交换券。', 'This action is skipped; you gain 1 coupon.')}</li>
            <li>${L('下一回合才可使用；如果下回合仍满足条件，可以再次触发。', 'You can use it next round; if the conditions are met again, the safety can trigger again.')}</li>
            <li>${L('跳过不会中止这一回合，回合末仍照常融化与降低蜡烛。', 'The skip does not end the round; melting and the candle still proceed as usual.')}</li>
          </ul>
        </div>
        <p class="safety__reward">${icon('ticket')}${L('交换券 +1', 'Coupon +1')}</p>
        <div class="modal-actions">
          <button class="btn btn--primary btn--large" type="button" data-modal-action="continue" data-autofocus>${L('收下并继续', 'Accept and continue')}</button>
        </div>
      </div>`;
  }

  function openSafetyModal() {
    if (!state || state.phase !== 'safety') return;
    showModal({
      html: safetyHTML(),
      variant: 'safety',
      kind: 'safety',
      dismissible: false,
      focusSelector: '[data-modal-action="continue"]',
      actions: {
        continue: continueAfterTrigger
      }
    });
  }

  function blockedHTML() {
    const player = activePlayer();
    return `
      <div class="safety">
        <div class="safety__icon">${icon('snow')}</div>
        <p class="modal__eyebrow">NO LEGAL MOVE</p>
        <h2 class="modal__title" id="modalTitle">${L('这一轮，只能跳过', 'This turn has to be skipped')}</h2>
        <div class="safety__who">${token(player.id)}<b>${esc(player.name)}</b><span>${L('没有可执行的行动', 'has no legal action')}</span></div>
        <div class="safety__reason">
          <p>${L('雪堆已空、封存已达上限，手里剩下的礼物都已拆开或破损，而且没有可用的交换券或可偷目标。本作在这里自动跳过，避免流程卡住。', 'The pile is empty, the seal limit is reached, the remaining gifts are already opened or damaged, and there is no coupon or target to use. The game skips this action so the round cannot stall.')}</p>
          <ul>
            <li>${L('不发交换券，也不执行任何行动。', 'No coupon is granted and no action is taken.')}</li>
            <li>${L('仍算完成这一轮行动；之后照常进入下一位。', 'It still counts as this player’s action; play continues to the next player.')}</li>
            <li>${L('所有玩家行动结束后，回合末融化与蜡烛下降不变。', 'After everyone has acted, melting and the candle still proceed normally.')}</li>
          </ul>
        </div>
        <div class="modal-actions">
          <button class="btn btn--primary btn--large" type="button" data-modal-action="continue" data-autofocus>${L('跳过并继续', 'Skip and continue')}</button>
        </div>
      </div>`;
  }

  function openBlockedModal() {
    if (!state || state.phase !== 'blocked') return;
    showModal({
      html: blockedHTML(),
      variant: 'safety',
      kind: 'blocked',
      dismissible: false,
      focusSelector: '[data-modal-action="continue"]',
      actions: {
        continue: continueAfterTrigger
      }
    });
  }

  /* ============================================================
   * 行动：确认与生效
   * ========================================================== */

  function openActionConfirm(action, giftId) {
    if (!state || state.phase !== 'await' || busy || aiThinking || activeIsAi()) return;
    const check = E.validateAction(state, action, giftId);
    if (!check.ok) {
      showToast(reasonLabel(check.reason) || L('这个行动现在不能执行', 'That action is not available right now.'), 'alert');
      return;
    }
    pendingAction = { action, giftId: action === 'draw' ? null : giftId };
    const meta = ACTION_META[action];
    const gift = action === 'draw' ? null : E.getGift(state, giftId);
    const player = activePlayer();
    const notes = [];
    let title = '';
    let extraNote = '';

    if (action === 'draw') {
      title = L('拆开一份新的期待？', 'Open a new surprise?');
      notes.push(L('从雪堆随机取一件雪礼，不揭示基础价值。', 'Take a random gift from the pile without revealing its base value.'));
      notes.push(L('它仍然是完整礼物：不会融化；结算时若仍完整且未封存，额外 +1 神秘加成。', 'It stays intact: it does not melt, and if it is still intact and unsealed at settlement, it gives a +1 mystery bonus.'));
      notes.push(L('但完整礼物也可能被盲偷，而且一旦被偷，次数会记在礼物上。', 'But an intact gift can also be taken blind, and any theft count stays on the gift.'));
    } else if (action === 'open') {
      title = L('拆开看看这份雪礼？', 'Open this gift and take a look?');
      notes.push(L('揭示基础价值；这件礼物的价值从此公开。', 'Reveals the base value; this gift’s value is public from now on.'));
      notes.push(L('状态变为“拆开”，暴露回合从 0 开始。', 'Its status becomes Opened, and exposure starts at 0.'));
      notes.push(L('本回合末不融化；下一回合末才开始按包装融化。拆开看不需要交换券。', 'It does not melt at the end of this round; packaging melt starts at the end of the next round. Opening costs no coupon.'));
    } else if (action === 'swap') {
      const owner = state.players[gift.owner];
      title = L('把这份雪礼换过来？', 'Take this gift in a swap?');
      notes.push(L(`你支付 1 张交换券；${owner.name} 获得 1 张交换券。被偷次数记在礼物上。`, `You pay 1 coupon; ${owner.name} gains 1 coupon. The theft count stays on the gift.`));
      if (gift.status === 'intact') {
        if (gift.thefts === 1) {
          notes.push(L('这是第 2 次被偷：立即破损，价值公开。', 'This is the 2nd theft: it becomes damaged immediately and its value becomes public.'));
          notes.push(L('完整转破损：本回合暴露保持 0，包装不融化，只结算破损额外 −1；下一回合才按包装正常融化。', 'Intact to damaged: exposure stays 0 this round, packaging does not melt, and only the extra −1 damage melt applies; normal packaging melt starts next round.'));
          extraNote = L('破损后价值会立刻公开；换手不会重置被偷次数。', 'Its value becomes public immediately; changing hands does not reset the theft count.');
        } else {
          notes.push(L(`这是第 ${gift.thefts + 1} 次被偷：它仍保持完整，价值继续保密，不会融化。`, `This is theft #${gift.thefts + 1}: it stays intact, its value stays hidden, and it does not melt.`));
        }
      } else if (gift.status === 'opened') {
        if (gift.thefts >= 1) {
          notes.push(L(`这是第 ${gift.thefts + 1} 次被偷：立即破损，价值公开。`, `This is theft #${gift.thefts + 1}: it becomes damaged immediately and its value becomes public.`));
          notes.push(L(`拆开转破损：不享受“保持 0”，沿用暴露 ${gift.exposure} 回合；本回合正常包装融化，并额外 −1。`, `Opened to damaged: the “stays at 0” exception does not apply; exposure stays at ${gift.exposure}, packaging melts normally this round, plus an extra −1.`));
          extraNote = L('暴露回合数不会因为换手清零。', 'Exposure rounds do not reset when the gift changes hands.');
        } else {
          notes.push(L(`这是第 ${gift.thefts + 1} 次被偷：仍为“拆开”，暴露 ${gift.exposure} 回合与当前价值保持不变。`, `This is theft #${gift.thefts + 1}: it stays Opened; exposure (${gift.exposure} rounds) and the current value stay unchanged.`));
        }
      } else if (gift.status === 'damaged') {
        notes.push(L(`这是第 ${gift.thefts + 1} 次被偷：仍为“破损”，价值保持公开。`, `This is theft #${gift.thefts + 1}: it stays Damaged, and its value remains public.`));
        notes.push(L('破损额外融化始终每回合 −1，不叠加。', 'The extra damage melt is always −1 per round and does not stack.'));
      }
      notes.push(L('不能偷封存礼物，也不能偷自己。', 'Sealed gifts cannot be taken, and you cannot take your own gift.'));
    } else if (action === 'seal') {
      title = L('把这份雪礼封存起来？', 'Seal this gift?');
      notes.push(L('揭示并锁定当前价值；锁定后不可被偷、不可交换、不可撤销。', 'Reveals and locks the current value; once sealed, it cannot be taken, swapped, or unsealed.'));
      if (gift.status === 'intact') {
        notes.push(L('这是完整封存：揭示基础价值并锁定，不保留神秘 +1，不进入暴露计时。', 'Intact seal: reveals and locks the base value; there is no +1 mystery bonus and no exposure timer.'));
      } else {
        notes.push(L('立即停止融化，锁定当前价值。', 'Stops melting immediately and locks the current value.'));
      }
      const sealedCount = E.getSealedCount(state, player.id);
      notes.push(L(`这将是你的第 ${sealedCount + 1} 件封存（上限 2 件）。`, `This will be your seal #${sealedCount + 1} (limit 2).`));
      extraNote = L('封存是不可撤销的行动。', 'Sealing cannot be undone.');
    }

    const giftSummary = gift
      ? `
        <div class="confirm__gift">
          ${token(gift.owner)}
          <div class="confirm__gift-name">
            ${L(`「${esc(giftName(gift))}」`, `“${esc(giftName(gift))}”`)}
            <small>${L(
              `${esc(state.players[gift.owner].name)}的${formatPackaging(gift)}包装 · 被偷 ${gift.thefts} 次`,
              `${esc(state.players[gift.owner].name)}’s ${formatPackaging(gift)} packaging · taken ${gift.thefts} ${gift.thefts === 1 ? 'time' : 'times'}`
            )}</small>
          </div>
          <span class="confirm__gift-status">${formatStatus(gift)}</span>
        </div>`
      : '';

    showModal({
      html: `
        <div class="confirm">
          <button class="modal-close" type="button" data-modal-close aria-label="${L('关闭', 'Close')}">${icon('close')}</button>
          <div class="confirm__icon">${icon(meta.icon)}</div>
          <p class="modal__eyebrow">${L(`${actionLabel(action)} · 立即生效`, `${actionLabel(action)} · applies immediately`)}</p>
          <h2 class="modal__title" id="modalTitle">${title}</h2>
          ${giftSummary}
          <ul class="confirm__notes">
            ${notes.map((note) => `<li>${esc(note)}</li>`).join('')}
          </ul>
          ${extraNote ? `<p class="confirm__note">${icon('info')}${esc(extraNote)}</p>` : ''}
          <div class="modal-actions">
            <button class="btn btn--ghost" type="button" data-modal-close>${L('再想想', 'Not yet')}</button>
            <button class="btn btn--primary" type="button" data-modal-action="confirm" data-autofocus>${L(`确认${actionLabel(action)}`, `Confirm ${actionLabel(action)}`)}</button>
          </div>
        </div>`,
      variant: 'confirm',
      kind: 'confirm',
      dismissible: true,
      focusSelector: '[data-modal-action="confirm"]',
      actions: {
        confirm: commitPendingAction
      }
    });
  }

  function commitPendingAction() {
    if (!state || !pendingAction || busy) return;
    const current = pendingAction;
    pendingAction = null;
    const swapTarget = current.action === 'swap' ? E.getGift(state, current.giftId) : null;
    const swapBefore = swapTarget ? swapTarget.status : null;
    const result = E.applyAction(state, current.action, current.giftId);
    if (!result.ok) {
      closeModal({ restoreFocus: false });
      busy = false;
      renderAll();
      showToast(reasonLabel(result.reason) || L('行动没有生效，请再试一次。', 'The action did not go through. Please try again.'), 'alert');
      focusDock();
      return;
    }
    armedAction = null;

    if (!tutorialMode) {
      gameMeta.actions.add(current.action);
      if (gameMeta.actions.size >= 4) unlockAchievement('four-weathers');
      if (current.action === 'seal') {
        gameMeta.seals += 1;
        if (gameMeta.seals >= 2) unlockAchievement('sealed-warmth');
      }
      if (current.action === 'swap' && swapBefore && swapBefore !== 'damaged') {
        const afterTarget = E.getGift(state, current.giftId);
        if (afterTarget && afterTarget.status === 'damaged') unlockAchievement('ice-breaker');
      }
    }

    busy = true;
    closeModal({ restoreFocus: false });
    renderAll({ pulseGiftId: result.giftId });
    scheduleAdvance(560);
  }

  function cancelTargeting() {
    if (busy) return;
    const previous = armedAction;
    armedAction = null;
    renderAll();
    if (previous) {
      const button = $(`.action-btn[data-mode="${previous}"]`, els.dock);
      if (button) button.focus({ preventScroll: true });
    }
  }

  function armAction(action) {
    if (!state || state.phase !== 'await' || busy || modal.open || aiThinking || activeIsAi()) return;
    const tutorialWanted = tutorialRequiredAction();
    if (tutorialWanted && action !== tutorialWanted) {
      showToast(
        L(`小课这一步，先试试「${actionLabel(tutorialWanted)}」。`, `For this lesson step, try “${actionLabel(tutorialWanted)}” first.`),
        'sparkle',
        2400
      );
      return;
    }
    const legal = E.legalActions(state, state.active);
    if (!legal[action] || !legal[action].ok) {
      showToast(legal[action] ? reasonLabel(legal[action].reason) : L('这个行动现在不能执行', 'That action is not available right now.'), 'alert');
      return;
    }
    if (action === 'draw') {
      armedAction = null;
      renderAll();
      openActionConfirm('draw', null);
      return;
    }
    if (armedAction === action) {
      cancelTargeting();
      return;
    }
    armedAction = action;
    renderAll();
    const firstTarget = $('.gift-card.is-eligible', els.players);
    if (firstTarget) {
      firstTarget.focus({ preventScroll: true });
    }
  }

  function pickGift(giftId) {
    if (!state || !armedAction || state.phase !== 'await' || busy || modal.open || aiThinking || activeIsAi()) return;
    const eligible = E.eligibleGiftIds(state, state.active, armedAction);
    if (!eligible.includes(giftId)) return;
    openActionConfirm(armedAction, giftId);
  }

  /* ============================================================
   * 渲染：顶栏与回合条
   * ========================================================== */

  function renderAll(options) {
    if (!state) return;
    const opts = options || {};
    renderTopCandle();
    renderTutorial();
    renderTurnBar();
    renderPlayers(opts);
    renderCandle();
    renderLog(opts);
    renderDock();
    syncHeader();
  }

  function renderTutorial() {
    if (!els.tutorialPanel) return;
    if (!tutorialMode || !state || state.gameOver) {
      els.tutorialPanel.hidden = true;
      els.tutorialPanel.innerHTML = '';
      return;
    }
    const stepIndex = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, state.round - 1));
    const step = TUTORIAL_STEPS[stepIndex];
    const humanTurn = state.phase === 'await' && state.active === 0 && !busy && !aiThinking;
    let status = L('稍等片刻…', 'One moment…');
    let statusClass = 'is-waiting';
    if (humanTurn) {
      status = L('轮到你动手', 'Your turn');
      statusClass = 'is-ready';
    } else if (state.phase === 'await' && activeIsAi()) {
      status = aiThinking
        ? L('雪灵老师正在想…', 'The teacher is thinking…')
        : L('雪灵老师正在拆新…', 'The teacher is drawing…');
    } else if (state.phase === 'acted' || state.phase === 'resolving' || busy) {
      status = L('做得好，等雪灵老师完成这一轮…', 'Nice — waiting for the teacher to finish this round…');
    }
    const dots = TUTORIAL_STEPS.map((_, index) => {
      const cls = index < stepIndex ? 'is-done' : index === stepIndex ? 'is-current' : '';
      return `<span class="tutorial-panel__dot ${cls}"></span>`;
    }).join('');
    els.tutorialPanel.hidden = false;
    els.tutorialPanel.innerHTML = `
      <div class="tutorial-panel__top">
        <div class="tutorial-panel__id">
          <span class="tutorial-panel__badge">${icon('sparkle')} ${L('雪夜小课', 'Snow Night lesson')}</span>
          <span class="tutorial-panel__dots" aria-hidden="true">${dots}</span>
        </div>
        <span class="tutorial-panel__status ${statusClass}">${esc(status)}</span>
        <button class="mini-link tutorial-panel__exit" type="button" data-ui="exit-tutorial">${L('退出小课', 'Exit lesson')}</button>
      </div>
      <div class="tutorial-panel__body">
        <span class="tutorial-panel__icon" aria-hidden="true">${icon(step.icon)}</span>
        <div class="tutorial-panel__copy">
          <p class="tutorial-panel__eyebrow">${L(`第 ${stepIndex + 1} / ${TUTORIAL_STEPS.length} 步 · ${step.label}`, `Step ${stepIndex + 1} / ${TUTORIAL_STEPS.length} · ${step.labelEn}`)}</p>
          <h2>${esc(stepText(step, 'title'))}</h2>
          <p class="tutorial-panel__lead">${esc(stepText(step, 'body'))}</p>
          <p class="tutorial-panel__tip">${icon('info')}<span>${esc(stepText(step, 'tip'))}</span></p>
        </div>
      </div>`;
  }

  function syncHeader() {
    if (!state) return;
    const blocked = busy || aiThinking;
    els.headerRulesBtn.disabled = blocked;
    els.headerRestartBtn.disabled = blocked;
  }

  function renderTopCandle() {
    if (!els.topCandle) return;
    if (!state) {
      els.topCandle.innerHTML = '';
      return;
    }
    if (state.gameOver) {
      els.topCandle.innerHTML = `${icon('flame')}<span>${L('蜡烛已燃尽', 'Candle burned out')}</span>`;
    } else {
      els.topCandle.innerHTML = `${icon('flame')}<span>${L(`还剩 <b>${state.roundsLeft}</b> 回合`, `<b>${state.roundsLeft}</b> rounds left`)}</span>`;
    }
  }

  function renderTurnBar() {
    if (!state) return;
    if (state.gameOver) {
      const settlement = state.settlement;
      const winner = state.players[settlement.winnerId];
      els.turnBar.innerHTML = `
        <div class="turnbar__top">
          <div class="turnbar__main">
            <span class="token token--lg" style="--accent:#e8c581;--soft:rgba(232,197,129,.15);--ink:#f8e1b0" aria-hidden="true">${icon('snow')}</span>
            <div class="min-w0">
              <p class="eyebrow">THE CANDLE HAS BURNED OUT</p>
              <h2 class="turnbar__title">${L('雪停了，礼物留下了。', 'The snow has stopped. The gifts remain.')}</h2>
            </div>
          </div>
          <div class="turnbar__pills">
            <span class="pill">${icon('crown')}${L('胜者', 'Winner')} <b>${esc(winner.name)}</b>${playerIsAi(winner.id) ? aiBadge() : ''}</span>
            <span class="pill">${icon('star')}<b>${settlement.rankings[0].total}</b> ${L('分', 'pts')}</span>
          </div>
        </div>
        <div class="turnbar__foot">
          <div class="turnbar__hint">
            <span>${icon('info')}${L('所有雪礼的价值已经公开。可以查看结算，或留在棋盘上复盘。', 'All gift values are now public. View the settlement, or stay at the table to review the game.')}</span>
          </div>
        </div>`;
      return;
    }

    const player = activePlayer();
    const playerIsSnowSpirit = activeIsAi();
    const total = state.playerCount;
    let hint = L('选择下方的一项行动；每位玩家每回合只做一件事。', 'Choose one action below; each player does one thing per round.');
    let hintClass = '';
    let hintIcon = 'info';
    if (armedAction) {
      hint = actionTarget(armedAction);
      hintClass = ' is-target';
      hintIcon = 'eye';
    } else if (aiThinking) {
      hint = L('雪灵正在思考下一步…', 'The Snow Spirit is thinking…');
      hintClass = ' is-thinking';
      hintIcon = 'snow';
    } else if (state.phase === 'safety') {
      hint = L('空手保底已触发，本次行动跳过。', 'Empty-Hand Safety triggered; this action is skipped.');
      hintIcon = 'ticket';
    } else if (state.phase === 'blocked') {
      hint = L('没有可执行的行动，本次行动跳过。', 'No legal action; this turn is skipped.');
      hintIcon = 'snow';
    } else if (state.phase === 'acted' || busy) {
      hint = L('行动已生效，正在进入下一位玩家…', 'Action applied — moving to the next player…');
      hintIcon = 'snow';
    } else if (playerIsSnowSpirit) {
      hint = L('雪灵正在准备行动…', 'The Snow Spirit is preparing…');
      hintClass = ' is-thinking';
      hintIcon = 'snow';
    }
    const orderItems = [];
    for (let i = 0; i < total; i += 1) {
      const id = (state.roundStart + i) % total;
      const isDone = i < state.actionIndex;
      const isCurrent = i === state.actionIndex;
      orderItems.push(`
        <li class="order-chip${isCurrent ? ' is-active' : ''}${isDone ? ' is-done' : ''}" ${isCurrent ? 'aria-current="step"' : ''}>
          ${token(id, 'token--xs')}
          <span class="order-chip__name">${esc(playerName(id))}</span>
        </li>`);
      if (i < total - 1) orderItems.push('<li class="order-arrow" aria-hidden="true">→</li>');
    }

    els.turnBar.innerHTML = `
      <div class="turnbar__top">
        <div class="turnbar__main">
          ${token(player.id, 'token--lg')}
          <div class="min-w0">
            <p class="eyebrow">${L(`第 ${state.round} / ${state.totalRounds} 回合 · 第 ${state.actionIndex + 1} / ${total} 位行动`, `Round ${state.round} / ${state.totalRounds} · Player ${state.actionIndex + 1} / ${total}`)}</p>
            <h2 class="turnbar__title"><span class="turnbar__verb">${L('轮到', 'Turn:')}</span><span class="turnbar__name">${esc(player.name)}</span>${playerIsSnowSpirit ? aiBadge() : ''}</h2>
          </div>
        </div>
        <div class="turnbar__pills">
          <span class="pill">${icon('flame')}${L(`剩余 <b>${state.roundsLeft}</b> 回合`, `<b>${state.roundsLeft}</b> rounds left`)}</span>
          <span class="pill">${icon('stack')}${L(`雪堆 <b>${state.pile.length}</b> 件`, `Pile <b>${state.pile.length}</b>`)}</span>
          <span class="pill">${icon('ticket')}${L(`券 <b>${player.coupons}</b>`, `Coupons <b>${player.coupons}</b>`)}</span>
        </div>
      </div>
      <div class="turnbar__foot">
        <div class="turnbar__hint${hintClass}">
          <span>${icon(hintIcon)}${esc(hint)}</span>
          ${armedAction ? `<button class="mini-link" type="button" data-ui="cancel-target">${L('取消选择', 'Cancel selection')}</button>` : ''}
        </div>
        <ol class="order-rail" aria-label="${L('本回合行动顺序', 'Turn order this round')}">
          ${orderItems.join('')}
        </ol>
      </div>`;
  }

  /* ============================================================
   * 渲染：玩家与雪礼
   * ========================================================== */

  function cardAriaLabel(gift) {
    const owner = state.players[gift.owner];
    const parts = [];
    parts.push(L(`选择${owner.name}的「${giftName(gift)}」`, `Select ${owner.name}’s “${giftName(gift)}”`));
    parts.push(L(`${formatPackaging(gift)}包装`, `${formatPackaging(gift)} packaging`));
    parts.push(formatStatus(gift));
    parts.push(L(`被偷 ${gift.thefts} 次`, `taken ${gift.thefts} ${gift.thefts === 1 ? 'time' : 'times'}`));
    parts.push(L(`暴露 ${gift.exposure} 回合`, `exposure ${gift.exposure} rounds`));
    if (E.isRevealed(state, gift)) parts.push(L(`当前价值 ${gift.value}`, `current value ${gift.value}`));
    else parts.push(L('价值保密', 'value hidden'));
    if (gift.status === 'sealed') parts.push(L('已锁定，不融化', 'locked, no melt'));
    else if (gift.status === 'intact') parts.push(L('下回合不融化', 'no melt next round'));
    else parts.push(L(`下回合预计融化 ${E.previewMelt(gift).amount}`, `projected melt next round ${E.previewMelt(gift).amount}`));
    return parts.join(L('，', ', '));
  }

  function meltTooltip(gift) {
    if (gift.status === 'sealed') return L('已锁定，不融化', 'Locked; no melt');
    if (gift.status === 'intact') return L('完整礼物不融化', 'Intact gifts do not melt');
    const pm = E.previewMelt(gift);
    if (pm.amount === 0) {
      if (gift.value <= 0) return L('价值已融尽，最低保持 0', 'Fully melted; minimum is 0');
      if (gift.packaging === 'thermal') {
        return L('保温未到节点，下回合预计不融化', 'Thermal has not reached its next threshold; projected melt next round: 0');
      }
      return L('下回合预计不融化', 'Projected melt next round: 0');
    }
    const bits = [];
    if (pm.packagingAmount > 0) bits.push(`${formatPackaging(gift)} −${pm.packagingAmount}`);
    if (pm.damageAmount > 0) bits.push(L('破损额外 −1', 'damage −1'));
    const currentRoundNote = gift.freshOpen
      ? L('；本回合新拆开，当回合不融化', '; newly opened this round, so it does not melt this round')
      : gift.freshBreak
        ? L('；本回合新破损，当回合仅额外 −1', '; newly damaged this round, so only the extra −1 applies')
        : '';
    return L(
      `下回合预计融化 −${pm.amount}${bits.length ? `（${bits.join(' + ')}）` : ''}${currentRoundNote}`,
      `Projected melt next round −${pm.amount}${bits.length ? ` (${bits.join(' + ')})` : ''}${currentRoundNote}`
    );
  }

  function giftCardHTML(gift, options) {
    const opts = options || {};
    const eligible = Boolean(opts.eligible);
    const dimmed = Boolean(opts.dimmed);
    const pulse = Boolean(opts.pulse);
    const style = Art.GIFT_PALETTES[(gift.id - 1) % Art.GIFT_PALETTES.length];
    const revealed = E.isRevealed(state, gift);
    const statusLabel = formatStatus(gift);
    const pm = E.previewMelt(gift);
    const sealed = gift.status === 'sealed';

    let valueLabel = L('秘密', 'Hidden');
    let valueText = '?';
    if (revealed) {
      valueLabel = sealed ? L('锁定', 'Locked') : gift.status === 'intact' ? L('价值', 'Value') : L('现值', 'Now');
      valueText = String(gift.value);
    }

    let exposureHtml = String(gift.exposure);
    let exposureClass = '';
    if (sealed) {
      exposureHtml = `${gift.exposure}<small>${L('冻结', 'frozen')}</small>`;
      exposureClass = ' metric--frozen';
    }

    let meltHtml = '';
    if (sealed) {
      meltHtml = `<div class="metric metric--locked" title="${L('已锁定，不融化', 'Locked; no melt')}"><span class="metric__label">${L('下回合', 'Next')}</span><span class="metric__value">${L('已锁定，不融化', 'Locked')}</span></div>`;
    } else if (gift.status === 'intact') {
      meltHtml = `<div class="metric metric--no-melt" title="${L('完整礼物不融化', 'Intact gifts do not melt')}"><span class="metric__label">${L('下回合', 'Next')}</span><span class="metric__value">${L('不融化', 'No melt')}</span></div>`;
    } else {
      const value = pm.amount > 0 ? `−${pm.amount}` : '0';
      let suffix = '';
      if (pm.amount === 0) {
        if (gift.value <= 0) suffix = `<small>${L('融尽', 'melted')}</small>`;
        else if (gift.packaging === 'thermal') suffix = `<small>${L('保温', 'Thermal')}</small>`;
      }
      meltHtml = `<div class="metric metric--melt" title="${attr(meltTooltip(gift))}"><span class="metric__label">${L('下回合', 'Next')}</span><span class="metric__value">${value}${suffix}</span></div>`;
    }

    const theftClass = gift.status === 'damaged' || gift.thefts >= 2
      ? ' theft--danger'
      : gift.thefts === 1
        ? ' theft--warning'
        : '';
    const classes = [
      'gift-card',
      `status-${gift.status}`,
      eligible ? 'is-eligible' : '',
      dimmed ? 'is-dimmed' : '',
      pulse ? 'is-pulsing' : ''
    ].filter(Boolean).join(' ');

    const statusIcon = sealed ? icon('lock') : '';
    const packIcon = gift.packaging === 'thin' ? icon('paper') : icon('warm');
    const bonus = state.revealedAll && gift.status === 'intact'
      ? `<span class="gift-card__bonus">${L('+1 神秘', '+1 mystery')}</span>`
      : '';
    const sealMark = sealed
      ? `<span class="gift-card__seal" aria-hidden="true">${icon('lock')}</span>`
      : '';
    const interactiveAttrs = eligible
      ? ` role="button" tabindex="0" aria-label="${attr(cardAriaLabel(gift) + L('。点击选择', '. Click to select.'))}"`
      : '';

    return `
      <article class="${classes}" data-gift-id="${gift.id}" style="--gift-glow:${style.glow};"${interactiveAttrs}>
        <div class="gift-card__art">
          ${Art.giftArtSVG(gift, 'card')}
          <span class="gift-tag gift-tag--status gift-tag--${gift.status}">${statusIcon}${statusLabel}</span>
          <span class="gift-tag gift-tag--pack">${packIcon}${formatPackaging(gift)}</span>
          ${sealMark}
          <span class="gift-card__value${revealed ? '' : ' is-hidden'}" title="${revealed ? (sealed ? L('已锁定价值', 'Locked value') : L('当前价值', 'Current value')) : L('基础价值尚未公开', 'Base value not revealed')}">
            <small>${valueLabel}</small>
            <strong>${valueText}</strong>
          </span>
          ${bonus}
        </div>
        <div class="gift-card__info">
          <div class="gift-card__name-row">
            <h4 class="gift-card__name">${esc(giftName(gift))}</h4>
            <span class="gift-card__number">#${String(gift.id).padStart(2, '0')}</span>
          </div>
          <div class="gift-card__metrics">
            <div class="metric${exposureClass}" title="${L('暴露回合数', 'Exposure rounds')}">
              <span class="metric__label">${L('暴露', 'Exposure')}</span>
              <span class="metric__value">${exposureHtml}</span>
            </div>
            ${meltHtml}
          </div>
          <div class="gift-card__foot">
            <span class="theft${theftClass}">${L(`被偷 ${gift.thefts} 次`, `Taken ${gift.thefts} ${gift.thefts === 1 ? 'time' : 'times'}`)}</span>
          </div>
        </div>
      </article>`;
  }

  function renderPlayers(options) {
    if (!state) return;
    const opts = options || {};
    const n = state.playerCount;
    const targeting = Boolean(armedAction) && state.phase === 'await' && !busy && !aiThinking && !activeIsAi() && !state.gameOver;
    const eligibleIds = targeting
      ? new Set(E.eligibleGiftIds(state, state.active, armedAction))
      : new Set();
    els.players.dataset.count = String(n);

    const panels = [];
    for (let id = 0; id < n; id += 1) {
      const player = state.players[id];
      const style = playerStyle(id);
      const isActive = !state.gameOver && id === state.active;
      const isAi = playerIsAi(id);
      const role = isActive
        ? (isAi
          ? `<span class="live-dot"></span>${aiThinking ? L('雪灵思考中', 'Snow Spirit thinking') : L('雪灵行动中', 'Snow Spirit acting')}`
          : `<span class="live-dot"></span>${L('行动中', 'On turn')}`)
        : (isAi ? 'SNOW SPIRIT' : `PLAYER 0${id + 1}`);
      const gifts = E.getPlayerGifts(state, id);
      const hand = gifts.length > 0
        ? gifts.map((gift) => giftCardHTML(gift, {
          eligible: targeting && eligibleIds.has(gift.id),
          dimmed: targeting && !eligibleIds.has(gift.id),
          pulse: opts.pulseGiftId === gift.id
        })).join('')
        : `
          <div class="empty-hand">
            <span class="empty-hand__mark">${icon('gift')}</span>
            <div><strong>${state.gameOver ? L('没有留下雪礼', 'No gifts left') : L('手上还没有雪礼', 'No gifts in hand yet')}</strong>${state.gameOver ? L('这一局，空手而归。', 'Empty-handed this game.') : L('从雪堆取一件，或把别人的换过来。', 'Take one from the pile, or swap for someone else’s.')}</div>
          </div>`;

      panels.push(`
        <article class="player-panel${isActive ? ' is-active' : ''}${isAi ? ' is-ai' : ''}" style="--accent:${style.accent};--soft:${style.soft};--ink:${style.ink}" aria-label="${L(`${player.name}的雪礼`, `${player.name}’s gifts`)}">
          <header class="player-panel__head">
            ${token(id)}
            <div class="player-panel__who">
              <p class="player-panel__role">${role}</p>
              <div class="player-panel__name-row">
                <h3 class="player-panel__name" title="${attr(player.name)}">${esc(player.name)}</h3>
                ${isAi ? aiBadge() : ''}
              </div>
            </div>
            <div class="player-panel__stats">
              <span class="stat-chip" title="${L('交换券', 'Coupons')}">${icon('ticket')}<b>${player.coupons}</b></span>
              <span class="stat-chip stat-chip--sealed" title="${L('已封存 / 上限', 'Sealed / limit')}">${icon('lock')}<b>${E.getSealedCount(state, id)}</b><small>/2</small></span>
            </div>
          </header>
          <div class="hand">${hand}</div>
        </article>`);
    }
    els.players.innerHTML = panels.join('');
  }

  /* ============================================================
   * 渲染：蜡烛与纪事
   * ========================================================== */

  function renderCandle() {
    if (!state) return;
    const rem = state.roundsLeft;
    const gameOver = state.gameOver;
    const startPlayer = state.players[state.roundStart];
    const sub = gameOver
      ? L('蜡烛燃尽，雪停了。', 'The candle is out. The snow has stopped.')
      : L(`第 ${state.round} / ${state.totalRounds} 回合 · 先手 ${esc(startPlayer.name)}`, `Round ${state.round} / ${state.totalRounds} · First player: ${esc(startPlayer.name)}`);

    els.candleCard.innerHTML = `
      <div class="candle-card__info">
        <p class="eyebrow">${gameOver ? 'THE CANDLE HAS BURNED OUT' : 'THE CANDLE'}</p>
        <div class="candle-card__count">
          <span class="candle-card__big">${rem}</span>
          <span class="candle-card__unit">${L('回合', 'rounds')}</span>
        </div>
        <p class="candle-card__sub">${sub}</p>
        <div class="candle-card__meta">
          <span class="candle-mini">${icon('flame')}${L('蜡烛每回合燃去一截', 'The candle burns down each round')}</span>
          <span class="candle-mini">${icon('stack')}${L(`雪堆 <b>${state.pile.length}</b> 件`, `Pile <b>${state.pile.length}</b>`)}</span>
        </div>
      </div>
      <button class="candle-visual" type="button" data-ui="open-secrets-candle" aria-label="${L('对着蜡烛许个愿，打开雪夜秘密匣', 'Make a wish at the candle and open the Secret Drawer')}" title="${L('对着蜡烛许个愿', 'Make a wish at the candle')}">
        ${Art.candleSVG(rem, lang)}
      </button>`;
  }

  function renderLog(options) {
    if (!state) return;
    const opts = options || {};
    const oldTop = els.logList.scrollTop;
    const count = state.logs.length;
    const shouldScroll = opts.forceLogScroll || count !== lastLogCount;
    const html = state.logs.map((entry) => {
      const kind = entry.kind || 'action';
      const view = I18n.translateLogEntry(entry, lang);
      const details = view.details && view.details.length
        ? `<ul class="log-entry__details">${view.details.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`
        : '';
      const roundTag = kind === 'round' ? '' : `<span class="log-entry__round">${L(`回合 ${entry.round}`, `Round ${entry.round}`)}</span>`;
      return `
        <article class="log-entry log-entry--${kind}">
          <span class="log-entry__icon" aria-hidden="true">${icon(LOG_ICONS[kind] || 'snow')}</span>
          <div class="log-entry__body">
            <p class="log-entry__text">${roundTag}${esc(view.text)}</p>
            ${details}
          </div>
        </article>`;
    }).join('');
    els.logList.innerHTML = html || `<p class="log-entry__text">${L('火还亮着，故事还没开始。', 'The fire is still lit. The story has not begun yet.')}</p>`;
    lastLogCount = count;
    requestAnimationFrame(() => {
      if (!els.logList) return;
      els.logList.scrollTop = shouldScroll ? els.logList.scrollHeight : oldTop;
    });
  }

  /* ============================================================
   * 渲染：底部行动坞
   * ========================================================== */

  function renderDock() {
    if (!state) {
      els.dock.innerHTML = '';
      return;
    }

    if (state.gameOver) {
      els.dock.innerHTML = `
        <div class="dock__inner">
          <div class="dock__head">
            <div class="dock__who">${icon('snow')}<span>${L('蜡烛已燃尽', 'The candle has burned out')}</span></div>
            <div class="dock__hint">${L('雪礼已经定格。查看结算，或再点一支蜡烛。', 'The gifts are final. View the settlement, or light another candle.')}</div>
          </div>
          <div class="dock__actions dock__actions--end">
            <button class="btn btn--ghost" type="button" data-ui="view-settlement">${icon('crown')}<span>${L('查看结算', 'View settlement')}</span></button>
            <button class="btn btn--primary" type="button" data-ui="play-again">${icon('restart')}<span>${L('再开一局', 'Play again')}</span></button>
          </div>
        </div>`;
      return;
    }

    const player = activePlayer();
    const isAiTurn = activeIsAi();
    const legal = !isAiTurn && state.phase === 'await' && !busy && !aiThinking
      ? E.legalActions(state, state.active)
      : null;
    const tutorialWanted = tutorialMode && !isAiTurn && state.phase === 'await' ? tutorialRequiredAction() : null;
    const tutorialLock = tutorialWanted && legal && legal[tutorialWanted] && legal[tutorialWanted].ok
      ? tutorialWanted
      : null;

    let hint;
    let hintClass = '';
    if (isAiTurn) {
      if (aiThinking) {
        hint = L('雪灵正在思考下一步…', 'The Snow Spirit is thinking…');
        hintClass = ' is-thinking';
      } else if (state.phase === 'acted' || busy) {
        hint = L('行动已生效，正在进入下一位…', 'Action applied — moving to the next player…');
      } else if (state.phase === 'safety') {
        hint = L('雪灵空手保底，跳过本次行动。', 'Snow Spirit Empty-Hand Safety; this action is skipped.');
      } else if (state.phase === 'blocked') {
        hint = L('雪灵没有可执行的行动，跳过本次行动。', 'The Snow Spirit has no legal action; this turn is skipped.');
      } else {
        hint = L('雪灵正在行动…', 'The Snow Spirit is acting…');
      }
    } else if (armedAction) {
      hint = `<strong>${esc(actionTarget(armedAction))}</strong>`;
    } else if (state.phase === 'acted' || busy) {
      hint = L('行动已生效，正在进入下一位…', 'Action applied — moving to the next player…');
    } else if (state.phase === 'safety') {
      hint = L('空手保底已触发，跳过本次行动。', 'Empty-Hand Safety triggered; this action is skipped.');
    } else if (state.phase === 'blocked') {
      hint = L('没有可执行的行动，跳过本次行动。', 'No legal action; this turn is skipped.');
    } else if (tutorialLock) {
      hint = L(`小课：先点「${actionLabel(tutorialLock)}」`, `Lesson: start with “${actionLabel(tutorialLock)}”`);
    } else {
      hint = L('本回合只能做一件事，四选一。', 'One action per turn — choose one of four.');
    }

    const buttons = ACTION_ORDER.map((key) => {
      const meta = ACTION_META[key];
      const enabled = Boolean(legal && legal[key] && legal[key].ok) && (!tutorialLock || key === tutorialLock);
      const reason = legal && legal[key] && legal[key].reason ? reasonLabel(legal[key].reason) : '';
      const pressed = armedAction === key;
      const hideHint = !enabled;
      let smallText = actionHint(key);
      if (hideHint) {
        if (isAiTurn) {
          smallText = aiThinking ? L('雪灵思考中', 'Snow Spirit thinking') : L('雪灵行动中', 'Snow Spirit acting');
        } else if (tutorialLock && key !== tutorialLock) {
          smallText = L('先完成当前小课', 'Finish the lesson step first');
        } else if (state.phase === 'await' && !busy) {
          smallText = reason || L('当前不可用', 'Unavailable');
        } else {
          smallText = L('等待回合推进', 'Waiting for the turn to advance');
        }
      } else if (tutorialLock === key) {
        smallText = L('跟着小课做这一步', 'Do this lesson step');
      }
      return `
        <button
          class="action-btn action-btn--${key}${tutorialLock === key ? ' is-tutorial-target' : ''}"
          type="button"
          data-mode="${key}"
          aria-pressed="${pressed}"
          title="${attr(smallText)}"
          ${enabled ? '' : 'disabled'}
        >
          <span class="action-btn__icon" aria-hidden="true">${icon(meta.icon)}</span>
          <span class="action-btn__text"><strong>${actionLabel(key)}</strong><small>${esc(smallText)}</small></span>
          ${key === 'swap' ? `<span class="action-btn__cost">${L('1 券', '1 coupon')}</span>` : ''}
        </button>`;
    }).join('');

    els.dock.innerHTML = `
      <div class="dock__inner${isAiTurn ? ' is-ai' : ''}">
        <div class="dock__head">
          <div class="dock__who">${token(player.id, 'token--xs')}<b>${esc(player.name)}</b>${isAiTurn ? aiBadge() : ''}</div>
          <div class="dock__hint${hintClass}">${hint}</div>
          ${armedAction ? `<button class="mini-link dock__cancel" type="button" data-ui="cancel-target">${L('取消', 'Cancel')}</button>` : ''}
        </div>
        <div class="dock__actions">${buttons}</div>
      </div>`;
  }

  function openSettlement() {
    if (!state || !state.settlement) return;
    const isTutorial = tutorialMode;
    if (!isTutorial) evaluateSettlementSecrets();
    const settlement = state.settlement;
    const winner = settlement.rankings.find((row) => row.rank === 1);
    const results = settlement.rankings.map((row) => {
      const isWinner = row.playerId === settlement.winnerId;
      const giftChips = row.gifts.map((gift) => {
        const valueText = gift.bonus > 0
          ? `${gift.valueContribution}${gift.bonus > 0 ? ' +1' : ''}`
          : String(gift.contribution);
        return `<span class="result-gift result-gift--${gift.status}">${esc(I18n.giftName(gift.name, lang))} <b>${valueText}</b></span>`;
      }).join('');
      const tieText = row.tiebreak === 'random'
        ? L('同分同比 · 随机定序', 'Tied on every criterion · random order')
        : L(`完整未封存 ${row.intactCount} · 封存 ${row.sealedCount}`, `Intact unsealed ${row.intactCount} · Sealed ${row.sealedCount}`);
      return `
        <article class="result-card${isWinner ? ' is-winner' : ''}">
          <div class="result-card__top">
            <span class="result-rank">${row.rank}</span>
            <div class="result-who">
              ${token(row.playerId, 'token--sm')}
              <div class="min-w0">
                <div class="name-line">
                  <strong>${esc(row.name)}</strong>
                  ${playerIsAi(row.playerId) ? aiBadge() : ''}
                </div>
                <small>${tieText}</small>
              </div>
            </div>
            <div class="result-score">${row.total}<small>${L('分', 'pts')}</small></div>
          </div>
          <div class="result-formula">
            <span>${L('封存', 'Sealed')} <b>${row.sealedValue}</b></span>
            <span>${L('未封存', 'Unsealed')} <b>${row.handValue}</b></span>
            <span>${L('神秘', 'Mystery')} <b>+${row.mystery}</b></span>
          </div>
          <div class="result-gifts">${giftChips}</div>
        </article>`;
    }).join('');

    const settleEyebrow = isTutorial ? 'THE LITTLE LESSON IS COMPLETE' : 'THE CANDLE HAS BURNED OUT';
    const settleTitle = isTutorial
      ? L('雪夜小课，结业啦。', 'Snow Night lesson complete.')
      : L('雪停了，礼物留下了。', 'The snow has stopped. The gifts remain.');
    const settleSub = isTutorial
      ? L(`第 ${state.round} 回合 · ${state.totalRounds} 回合小课结束 · 你已经走完四种行动`, `Round ${state.round} · ${state.totalRounds}-round lesson complete · you tried all four actions`)
      : L(`第 ${state.round} 回合 · 蜡烛燃尽 · 立即结算`, `Round ${state.round} · the candle is out · settle now`);
    const winnerLabel = isTutorial ? 'THE LITTLE LESSON TOP SCORE' : "THIS YEAR'S MELTING WINNER";
    const lessonRecap = isTutorial
      ? `
        <div class="settle__lesson">
          <p class="settle__lesson-title">${icon('sparkle')} ${L('小课回顾', 'Lesson recap')}</p>
          <div class="settle__lesson-grid">
            <span><b>${L('拆开看', 'Open')}</b>${L('：公开底价，当回合不融化。', ': reveals the base value and does not melt this round.')}</span>
            <span><b>${L('封存', 'Seal')}</b>${L('：锁定当前价值，每人最多 2 件。', ': locks the current value; at most 2 per player.')}</span>
            <span><b>${L('交换', 'Swap')}</b>${L('：花 1 张券；第二次被偷会破损。', ': costs 1 coupon; the second theft damages the gift.')}</span>
            <span><b>${L('结算', 'Scoring')}</b>${L('：封存 + 手中未封存 + 完整未封存每件 +1。', ': sealed + unsealed in hand + 1 per intact unsealed gift.')}</span>
          </div>
          <p class="settle__lesson-note">${L('正式对局是 8 回合、2–4 位玩家；下回合预计融化，就写在每张雪礼卡片上。', 'A full game runs 8 rounds with 2–4 players. The projected melt for next round is written on every gift card.')}</p>
        </div>`
      : '';
    const settleActions = isTutorial
      ? {
        'tutorial-again': () => {
          closeAllConfetti();
          startTutorial();
        },
        'tutorial-start': () => {
          closeAllConfetti();
          leaveTutorialForSetup();
        }
      }
      : {
        again: () => {
          closeAllConfetti();
          openSetup({
            count: lastConfig.playerCount,
            names: lastConfig.names,
            mode: lastConfig.mode,
            returnTo: 'settlement'
          });
        },
        board: () => {
          closeModal({ restoreFocus: false });
          renderAll();
          closeAllConfetti();
          setTimeout(focusDock, 50);
        }
      };

    showModal({
      html: `
        <div class="settle">
          <div class="settle__hero">
            <p class="eyebrow">${settleEyebrow}</p>
            <h2 class="settle__title" id="modalTitle">${settleTitle}</h2>
            <p class="settle__sub">${settleSub}</p>
            <div class="winner">
              <div class="winner__crown">${icon('crown')}</div>
              <div class="winner__token">${token(settlement.winnerId, 'token--lg')}</div>
              <p class="winner__label">${winnerLabel}</p>
              <h3 class="winner__name">${esc(settlement.winnerName)}${playerIsAi(settlement.winnerId) ? aiBadge() : ''}</h3>
              <p class="winner__score"><strong>${winner.total}</strong><span>${L('分', 'pts')}</span></p>
              <p class="winner__rule">${esc(I18n.decidingText(settlement.decidingRule, lang))}</p>
            </div>
          </div>
          <div class="settle__body">
            <div class="settle__section-head">
              <h3>${L('雪礼清单', 'Gift list')}</h3>
              <span>${L('交换券不计分', 'Coupons do not count')}</span>
            </div>
            <div class="results">${results}</div>
            ${isTutorial
              ? lessonRecap
              : `<p class="settle__note">${L('总分 = 封存礼物价值 + 手中未封存礼物当前价值 + 完整未封存礼物每件 +1 神秘加成。<br>平局依次比较：完整未封存礼物数量 → 封存件数 → 随机。', 'Total = sealed gift values + current values of unsealed gifts in hand + 1 mystery bonus per intact unsealed gift.<br>Tiebreaks: number of intact unsealed gifts → number of sealed gifts → random.')}</p>
                 ${settlementSecretLine()}`}
            ${isTutorial
              ? `<div class="settle__actions">
                   <button class="btn btn--ghost" type="button" data-modal-action="tutorial-again">${L('再走一遍', 'Take the lesson again')}</button>
                   <button class="btn btn--primary" type="button" data-modal-action="tutorial-start" data-autofocus>${L('去正式对局', 'Start a real game')}</button>
                 </div>`
              : `<div class="settle__actions">
                   <button class="btn btn--ghost" type="button" data-modal-action="board">${L('留在棋盘', 'Stay at the table')}</button>
                   <button class="btn btn--primary" type="button" data-modal-action="again" data-autofocus>${L('再开一局', 'Play again')}</button>
                 </div>`}
          </div>
        </div>`,
      variant: 'settlement',
      kind: 'settlement',
      dismissible: false,
      focusSelector: isTutorial ? '[data-modal-action="tutorial-start"]' : '[data-modal-action="again"]',
      actions: settleActions
    });

    setTimeout(() => burstConfetti(), 160);
  }

  /* ============================================================
   * 轻提示与彩纸
   * ========================================================== */

  function showToast(text, iconName, duration) {
    if (!els.toastStack) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `${icon(iconName || 'snow')}<span class="toast__text"></span>`;
    toast.querySelector('.toast__text').textContent = text;
    els.toastStack.appendChild(toast);
    while (els.toastStack.children.length > 2) {
      els.toastStack.removeChild(els.toastStack.firstElementChild);
    }
    const timeout = setTimeout(() => {
      toast.classList.add('is-leaving');
      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 280);
    }, duration || 2600);
    toast.addEventListener('animationend', (event) => {
      if (event.animationName === 'toastOut') clearTimeout(timeout);
    });
  }

  function burstConfetti() {
    if (!els.confetti) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    closeAllConfetti();
    const colors = ['#e8c581', '#f3dfb1', '#ec7e6c', '#68c2a7', '#a9e2da', '#f4b36d', '#9fb4ef', '#f7f1e4'];
    const count = window.innerWidth <= 700 ? 36 : 64;
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      const piece = document.createElement('span');
      piece.className = 'confetti__piece';
      const size = 5 + Math.random() * 6;
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[Math.floor(Math.random() * colors.length)];
      piece.style.width = `${size}px`;
      piece.style.height = `${size * (Math.random() > 0.55 ? 1.8 : 1)}px`;
      piece.style.borderRadius = Math.random() > 0.7 ? '50%' : '2px';
      piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 170}px`);
      piece.style.setProperty('--spin', `${360 + Math.random() * 900}deg`);
      piece.style.setProperty('--duration', `${2.8 + Math.random() * 1.8}s`);
      piece.style.setProperty('--delay', `${Math.random() * 0.7}s`);
      fragment.appendChild(piece);
    }
    els.confetti.appendChild(fragment);
    setTimeout(closeAllConfetti, 5200);
  }

  function closeAllConfetti() {
    if (els.confetti) els.confetti.innerHTML = '';
  }

  /* ============================================================
   * 后端雪景：canvas 飘雪
   * ========================================================== */

  function initSnow() {
    const canvas = els.snowCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0;
    let height = 0;
    let dpr = 1;
    let flakes = [];
    let lastTime = 0;
    let raf = null;

    function makeFlakes() {
      const count = width < 620 ? 34 : width < 1024 ? 52 : 72;
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.7 + Math.random() * 2.1,
        speed: 12 + Math.random() * 28,
        drift: -8 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
        sway: 8 + Math.random() * 18,
        alpha: 0.28 + Math.random() * 0.48
      }));
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeFlakes();
      draw(0);
    }

    function drawSample() {
      ctx.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        drawFlake(flake);
      }
    }

    function drawFlake(flake) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(247, 244, 236, ${flake.alpha})`;
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }

    function draw(delta) {
      ctx.clearRect(0, 0, width, height);
      const dt = Math.min(delta / 1000, 0.05);
      for (const flake of flakes) {
        if (!reduce.matches) {
          flake.y += flake.speed * dt;
          flake.x += (flake.drift + Math.sin(flake.phase + flake.y * 0.008) * flake.sway) * dt;
          flake.phase += dt * 0.35;
          if (flake.y > height + 12) {
            flake.y = -12;
            flake.x = Math.random() * width;
          }
          if (flake.x < -20) flake.x = width + 18;
          if (flake.x > width + 20) flake.x = -18;
        }
        drawFlake(flake);
      }
    }

    function frame(now) {
      if (!lastTime) lastTime = now;
      const delta = now - lastTime;
      lastTime = now;
      draw(delta);
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (raf) return;
      if (reduce.matches) {
        drawSample();
        return;
      }
      lastTime = 0;
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    }

    resize();
    start();
    window.addEventListener('resize', () => {
      stop();
      resize();
      start();
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });
    if (reduce.addEventListener) {
      reduce.addEventListener('change', () => {
        stop();
        if (reduce.matches) drawSample();
        else start();
      });
    }
    snow = { stop, start };
  }

  /* ============================================================
   * 事件绑定
   * ========================================================== */

  function handleModalAction(event, button) {
    const name = button.dataset.modalAction;
    const handler = modal.actions[name];
    if (typeof handler === 'function') {
      event.preventDefault();
      handler(event, button);
    }
  }

  function handleClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const modalClose = target.closest('[data-modal-close]');
    if (modalClose && modal.open) {
      event.preventDefault();
      dismissModal();
      return;
    }

    const modalAction = target.closest('[data-modal-action]');
    if (modalAction && modal.open) {
      handleModalAction(event, modalAction);
      return;
    }

    if (!modal.open && !busy && !aiThinking && state && state.phase === 'await' && !activeIsAi()) {
      const giftCard = target.closest('.gift-card.is-eligible');
      if (giftCard && els.players.contains(giftCard)) {
        event.preventDefault();
        pickGift(Number(giftCard.dataset.giftId));
        return;
      }
    }

    const modeButton = target.closest('[data-mode]');
    if (modeButton && els.dock.contains(modeButton)) {
      event.preventDefault();
      armAction(modeButton.dataset.mode);
      return;
    }

    const ui = target.closest('[data-ui]');
    if (!ui) return;
    const action = ui.dataset.ui;

    if (action === 'toggle-lang') {
      event.preventDefault();
      toggleLanguage();
      return;
    }
    if (action === 'exit-tutorial') {
      event.preventDefault();
      exitTutorial();
      return;
    }
    if (action === 'open-letter') {
      event.preventDefault();
      openLetter({ from: 'welcome' });
      return;
    }
    if (action === 'open-secrets' || action === 'open-secrets-candle') {
      event.preventDefault();
      if (!modal.open && !busy && !aiThinking) {
        openSecretCabinet({
          returnTo: 'game',
          source: action === 'open-secrets-candle' ? 'candle' : 'brand'
        });
      }
      return;
    }
    if (action === 'cancel-target') {
      event.preventDefault();
      cancelTargeting();
      return;
    }
    if (action === 'open-rules') {
      event.preventDefault();
      if (!busy && !aiThinking) openRules(null);
      return;
    }
    if (action === 'restart') {
      event.preventDefault();
      openRestartConfirm();
      return;
    }
    if (action === 'view-settlement') {
      event.preventDefault();
      openSettlement();
      return;
    }
    if (action === 'play-again') {
      event.preventDefault();
      openSetup({
        count: lastConfig.playerCount,
        names: lastConfig.names,
        mode: lastConfig.mode,
        returnTo: state && state.gameOver ? 'game' : 'game'
      });
      return;
    }
  }

  function handleKeydown(event) {
    if (modal.open) {
      if (event.key === 'Escape') {
        if (modal.dismissible) {
          event.preventDefault();
          dismissModal();
        }
        return;
      }
      trapModalFocus(event);
      return;
    }

    if (event.key === 'Escape' && armedAction) {
      event.preventDefault();
      cancelTargeting();
      return;
    }

    if ((event.key === 'Enter' || event.key === ' ') && state && state.phase === 'await' && !busy && !aiThinking && humanCanAct()) {
      const target = event.target;
      if (target instanceof Element) {
        const giftCard = target.closest('.gift-card.is-eligible');
        if (giftCard && els.players.contains(giftCard)) {
          event.preventDefault();
          pickGift(Number(giftCard.dataset.giftId));
        }
      }
    }
  }

  function handleSubmit(event) {
    if (event.target && event.target.id === 'setupForm' && modal.open && modal.kind === 'setup') {
      event.preventDefault();
      startGameFromSetup();
    }
  }

  function handleScrimClick() {
    if (modal.open && modal.dismissible) dismissModal();
  }

  function init() {
    initSnow();
    refreshSecretLanguage();
    syncChrome();
    loadSecretProgress();
    document.addEventListener('click', handleClick);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('submit', handleSubmit);
    els.overlayScrim.addEventListener('click', handleScrimClick);
    els.modalContent.addEventListener('input', () => {
      if (modal.open && modal.kind === 'setup') {
        const error = $('#setupError', els.modalContent);
        if (error) {
          error.hidden = true;
          error.textContent = '';
        }
      }
    });
    els.modalContent.addEventListener('scroll', () => {}, { passive: true });
    openWelcome();
  }

  /* 调试入口：只在地址带 #debug 时暴露，方便检查边界局面与截图。 */
  function installDebugApi() {
    window.__SnowSwapUI = {
      getState: () => state,
      isModalOpen: () => modal.open,
      isBusy: () => busy,
      isAiThinking: () => aiThinking,
      isTutorial: () => tutorialMode,
      startTutorial,
      getArmedAction: () => armedAction,
      getAiSeats: () => Array.from(aiSeats),
      refresh: (options) => renderAll(options || { forceLogScroll: true }),
      handleTurnStart,
      getSecrets: () => ({ unlocked: Object.assign({}, secretProgress.unlocked) }),
      setStateForTest(next, options) {
        clearTransitionTimers();
        if (modal.open) closeModal({ restoreFocus: false });
        state = next;
        tutorialMode = false;
        aiSeats = new Set(options && Array.isArray(options.aiSeats) ? options.aiSeats : []);
        gameMeta = freshGameMeta();
        gameStarted = true;
        busy = false;
        armedAction = null;
        pendingAction = null;
        aiThinking = false;
        lastLogCount = -1;
        els.app.hidden = false;
        els.app.inert = false;
        renderAll({ forceLogScroll: true });
      },
      openSafetyModal,
      openBlockedModal,
      openSettlement,
      openActionConfirm
    };
  }
  if (location.hash === '#debug' || location.search.indexOf('debug=1') !== -1) {
    installDebugApi();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
