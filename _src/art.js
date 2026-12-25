/*
 * 融雪交换 · 内联视觉资产
 * 所有插画都用 SVG 现场绘制，因此这个 HTML 可以离线、单文件地送人。
 */
(function (root) {
  'use strict';

  const PLAYER_STYLES = [
    { icon: 'star', accent: '#f08a78', soft: 'rgba(240, 138, 120, 0.17)', ink: '#ffe0d3' },
    { icon: 'pine', accent: '#74cdb1', soft: 'rgba(116, 205, 177, 0.16)', ink: '#d2f6e9' },
    { icon: 'bell', accent: '#ecc886', soft: 'rgba(236, 200, 134, 0.16)', ink: '#fae6bd' },
    { icon: 'cookie', accent: '#a9bcf3', soft: 'rgba(169, 188, 243, 0.16)', ink: '#e1e8ff' }
  ];

  const GIFT_PALETTES = [
    { body: '#c7564e', dark: '#8d3031', lid: '#e16f5f', lidDark: '#ae4942', ribbon: '#f4dba8', ribbonDark: '#c9a66c', pattern: 'snow', glow: '#ff9a86' },
    { body: '#2f7167', dark: '#1b453f', lid: '#4a9482', lidDark: '#2b6257', ribbon: '#f4dfb5', ribbonDark: '#ceac72', pattern: 'dots', glow: '#7ed6bd' },
    { body: '#cf9546', dark: '#926426', lid: '#e7b45f', lidDark: '#b07d38', ribbon: '#fff1d6', ribbonDark: '#d8be91', pattern: 'stripes', glow: '#ffc670' },
    { body: '#6c4c80', dark: '#422d51', lid: '#8d659e', lidDark: '#5e3f6f', ribbon: '#f0d7a7', ribbonDark: '#c5a16b', pattern: 'snow', glow: '#c8a0dc' },
    { body: '#3d6f93', dark: '#26475f', lid: '#5e91b4', lidDark: '#3c6381', ribbon: '#f6deae', ribbonDark: '#caa76c', pattern: 'dots', glow: '#8dc8ec' },
    { body: '#aa5940', dark: '#703628', lid: '#cd7559', lidDark: '#924a35', ribbon: '#f5e3bf', ribbonDark: '#c9aa7a', pattern: 'stripes', glow: '#ffaf8e' },
    { body: '#357552', dark: '#214c35', lid: '#5a9b6f', lidDark: '#37704a', ribbon: '#f7ddac', ribbonDark: '#caa56a', pattern: 'snow', glow: '#90d8a8' },
    { body: '#9e4861', dark: '#662d3e', lid: '#bd647c', lidDark: '#833e52', ribbon: '#f4d8a2', ribbonDark: '#c7a26a', pattern: 'dots', glow: '#f294a9' },
    { body: '#7a6542', dark: '#51412a', lid: '#a18a5f', lidDark: '#6f5b3a', ribbon: '#f9e4ba', ribbonDark: '#cfb07c', pattern: 'stripes', glow: '#e4ca94' },
    { body: '#3e708f', dark: '#284b64', lid: '#6390b1', lidDark: '#41657e', ribbon: '#f3d9a4', ribbonDark: '#c8a369', pattern: 'snow', glow: '#8fcbe9' }
  ];

  function giftPattern(pattern, palette) {
    if (pattern === 'dots') {
      return `<circle cx="4" cy="4" r="1.35" fill="${palette.ribbon}" opacity=".62"/><circle cx="11" cy="10" r="1.05" fill="${palette.ribbon}" opacity=".48"/><circle cx="12" cy="3" r=".65" fill="${palette.ribbon}" opacity=".34"/>`;
    }
    if (pattern === 'stripes') {
      return `<path d="M-2 11 11 -2M4 16 17 3" stroke="${palette.ribbon}" stroke-width="2" opacity=".44"/>`;
    }
    return `<path d="M7 1.2v11.6M1.2 7h11.6M3.2 3.2l7.6 7.6M10.8 3.2l-7.6 7.6" stroke="${palette.ribbon}" stroke-width=".8" opacity=".48"/>`;
  }

  function bow(x, y, scale, palette, rotate) {
    return `
      <g transform="translate(${x} ${y}) rotate(${rotate || 0}) scale(${scale})">
        <path d="M0 0C-8 -12 -22 -14 -26 -6C-30 2 -12 7 0 2Z" fill="url(#ss-ribbon-${palette.uid})"/>
        <path d="M0 0C8 -12 22 -14 26 -6C30 2 12 7 0 2Z" fill="url(#ss-ribbon-${palette.uid})"/>
        <path d="M-2 1C-8 8 -16 12 -19 18C-12 17 -5 12 -1 5Z" fill="${palette.ribbonDark}" opacity=".9"/>
        <path d="M2 1C8 8 16 12 19 18C12 17 5 12 1 5Z" fill="${palette.ribbonDark}" opacity=".9"/>
        <circle cx="0" cy="1" r="4.6" fill="${palette.ribbon}"/>
        <circle cx="-1.4" cy="-0.4" r="1.5" fill="${palette.ribbonDark}" opacity=".4"/>
      </g>`;
  }

  /**
   * 礼盒插画。giftArtSVG 的 viewBox 是 180×100，方便卡面统一裁切。
   */
  function giftArtSVG(gift, uid) {
    const palette = Object.assign({
      uid: `${uid || 'gift'}-${gift.id}`
    }, GIFT_PALETTES[(gift.id - 1) % GIFT_PALETTES.length]);

    const bodyId = `ss-body-${palette.uid}`;
    const lidId = `ss-lid-${palette.uid}`;
    const ribbonId = `ss-ribbon-${palette.uid}`;
    const patId = `ss-pat-${palette.uid}`;

    const defs = `
      <defs>
        <linearGradient id="${bodyId}" x1="0" y1="0" x2=".85" y2="1">
          <stop offset="0" stop-color="${palette.body}"/>
          <stop offset="1" stop-color="${palette.dark}"/>
        </linearGradient>
        <linearGradient id="${lidId}" x1="0" y1="0" x2=".6" y2="1">
          <stop offset="0" stop-color="${palette.lid}"/>
          <stop offset="1" stop-color="${palette.lidDark}"/>
        </linearGradient>
        <linearGradient id="${ribbonId}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fff5df"/>
          <stop offset=".48" stop-color="${palette.ribbon}"/>
          <stop offset="1" stop-color="${palette.ribbonDark}"/>
        </linearGradient>
        <pattern id="${patId}" width="14" height="14" patternUnits="userSpaceOnUse">
          ${giftPattern(palette.pattern, palette)}
        </pattern>
      </defs>`;

    const shadow = `<ellipse cx="90" cy="93" rx="56" ry="5.2" fill="#020b0d" opacity=".42"/>`;
    const sparkles = `
      <path d="M151 18l1.3 3.5 3.5 1.3-3.5 1.3-1.3 3.5-1.3-3.5-3.5-1.3 3.5-1.3Z" fill="${palette.ribbon}" opacity=".62"/>
      <path d="M17 52l1 2.7 2.7 1-2.7 1-1 2.7-1-2.7-2.7-1 2.7-1Z" fill="${palette.ribbon}" opacity=".36"/>
      <circle cx="34" cy="20" r="1.1" fill="${palette.ribbon}" opacity=".38"/>
      <circle cx="143" cy="74" r=".9" fill="${palette.ribbon}" opacity=".3"/>`;

    let shape = '';
    let crack = '';

    if (gift.packaging === 'thermal') {
      shape = `
        <g>
          <rect x="29" y="38" width="122" height="51" rx="24" fill="url(#${bodyId})"/>
          <rect x="29" y="38" width="122" height="51" rx="24" fill="url(#${patId})" opacity=".34"/>
          <path d="M48 43C55 57 56 72 51 87M69 40C75 55 75 74 70 89M111 40C105 55 105 74 110 89M132 43C125 57 124 72 129 87" fill="none" stroke="${palette.ribbon}" stroke-width=".65" stroke-dasharray="2 4" opacity=".28"/>
          <rect x="25" y="27" width="130" height="24" rx="12" fill="url(#${lidId})"/>
          <rect x="25" y="27" width="130" height="24" rx="12" fill="url(#${patId})" opacity=".3"/>
          <path d="M38 29C62 25 118 25 142 29" fill="none" stroke="#fff" stroke-width="1.2" opacity=".16"/>
          <rect x="82" y="24" width="16" height="66" rx="7" fill="url(#${ribbonId})"/>
          <rect x="85" y="25" width="3" height="64" rx="1.5" fill="#fff" opacity=".25"/>
          <rect x="73" y="66" width="34" height="8" rx="4" fill="${palette.dark}" opacity=".42"/>
          <path d="M70 70h40" stroke="${palette.ribbon}" stroke-width="1" opacity=".4"/>
          <circle cx="90" cy="66" r="6.4" fill="${palette.ribbon}" stroke="${palette.ribbonDark}" stroke-width="1.2"/>
          <circle cx="90" cy="66" r="2.2" fill="${palette.lidDark}" opacity=".5"/>
          ${bow(90, 25, 0.66, palette, 0)}
          ${gift.status === 'sealed' ? '' : ''}
        </g>`;
      crack = `<path d="M104 49l8 10-5 8 13 11-4 10 7 6M104 49l-7 8 4 7" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".42"/>`;
    } else {
      shape = `
        <g>
          <rect x="31" y="39" width="118" height="49" rx="7" fill="url(#${bodyId})"/>
          <rect x="31" y="39" width="118" height="49" rx="7" fill="url(#${patId})" opacity=".4"/>
          <path d="M38 42h104" stroke="#fff" stroke-width="1" opacity=".13"/>
          <rect x="26" y="28" width="128" height="20" rx="6" fill="url(#${lidId})"/>
          <rect x="26" y="28" width="128" height="20" rx="6" fill="url(#${patId})" opacity=".37"/>
          <path d="M33 31h114" stroke="#fff" stroke-width="1.2" opacity=".18"/>
          <rect x="82" y="25" width="16" height="65" rx="3.5" fill="url(#${ribbonId})"/>
          <rect x="85" y="27" width="3" height="60" rx="1.5" fill="#fff" opacity=".23"/>
          <rect x="27" y="33" width="126" height="6" rx="3" fill="url(#${ribbonId})" opacity=".86"/>
          <path d="M30 57c2 8 2 20 0 27M150 57c-2 8-2 20 0 27" fill="none" stroke="#fff" stroke-width="1" opacity=".1"/>
          ${bow(90, 26, 0.72, palette, 0)}
        </g>`;
      crack = `<path d="M108 46l7 9-4 7 11 9-3 9 6 5M108 46l-6 7 3 6" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round" opacity=".42"/>`;
    }

    const damaged = gift.status === 'damaged'
      ? `<g class="gift-svg__crack">${crack}<path d="M58 72l6-4 5 6-3 6" fill="none" stroke="#fff" stroke-width=".8" stroke-linecap="round" opacity=".22"/></g>`
      : '';

    return `
      <svg viewBox="0 0 180 100" class="gift-svg" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
        ${defs}
        ${shadow}
        ${sparkles}
        ${shape}
        ${damaged}
      </svg>`;
  }

  /**
   * 八段蜡烛。每段对应一个剩余回合，烧掉的段落只留下虚线轮廓。
   */
  function candleSVG(remaining, lang) {
    const rem = Math.max(0, Math.min(8, remaining));
    const aria = lang === 'en' ? `Candle: ${rem} segments left` : `蜡烛剩余 ${rem} 段`;
    const baseY = 137;
    const step = 13;
    const height = 11;
    let segments = '';
    for (let s = 0; s < 8; s += 1) {
      const y = baseY - (s + 1) * step;
      if (s < rem) {
        segments += `
          <rect x="26" y="${y}" width="38" height="${height}" rx="3.2" fill="url(#ss-candle-wax)"/>
          <path d="M30 ${y + 3.2}h30" stroke="#fff" stroke-width=".8" opacity=".18"/>
          <path d="M32 ${y + 9.2}h26" stroke="#6f4425" stroke-width=".7" opacity=".15"/>`;
      } else {
        segments += `<rect x="26" y="${y}" width="38" height="${height}" rx="3.2" fill="rgba(247,230,198,.025)" stroke="rgba(247,230,198,.14)" stroke-width=".8" stroke-dasharray="2 3"/>`;
      }
    }

    const top = baseY - rem * step;
    let flame = '';
    if (rem > 0) {
      flame = `
        <g transform="translate(45 ${top})">
          <ellipse cx="0" cy="-9" rx="19" ry="24" fill="#ffb35a" opacity=".18" filter="url(#ss-candle-glow)"/>
          <path d="M0 -2v-5" stroke="#3a2317" stroke-width="1.4" stroke-linecap="round"/>
          <g class="candle-svg__flame">
            <path d="M0 -32C10 -22 15 -12 10 -6C5 0 -8 1 -13 -7C-18 -15 -8 -22 0 -32Z" fill="#ffc36c"/>
            <path d="M0 -21C6 -14 7 -8 3 -4C0 -1 -5 -3 -6 -8C-7 -13 -3 -17 0 -21Z" fill="#fff4d4"/>
          </g>
        </g>
        <ellipse cx="45" cy="${top}" rx="18.5" ry="4.6" fill="#f8e7c4"/>
        <path d="M27 ${top + 1}C27 ${top + 13} 31 ${top + 19} 33 ${top + 10}C32 ${top + 6} 31 ${top + 3} 31 ${top + 2}Z" fill="#f0d29b" opacity=".9"/>
        <path d="M63 ${top + 1}C64 ${top + 10} 60 ${top + 16} 58 ${top + 9}C59 ${top + 5} 60 ${top + 3} 60 ${top + 2}Z" fill="#e8c58a" opacity=".8"/>`;
    } else {
      flame = `
        <path class="candle-svg__smoke" d="M45 121C40 112 50 108 45 97C42 91 45 87 48 84" fill="none" stroke="rgba(234,226,211,.55)" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 4"/>`;
    }

    return `
      <svg class="candle-svg" viewBox="0 0 90 170" role="img" aria-label="${aria}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="ss-candle-wax" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stop-color="#d5aa6f"/>
            <stop offset=".25" stop-color="#f8e4bc"/>
            <stop offset=".68" stop-color="#edcf9e"/>
            <stop offset="1" stop-color="#c49559"/>
          </linearGradient>
          <filter id="ss-candle-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="7"/>
          </filter>
        </defs>
        <ellipse cx="45" cy="143" rx="35" ry="9" fill="#020b0d" opacity=".35"/>
        <ellipse cx="45" cy="137" rx="31" ry="7" fill="#6c4b28"/>
        <ellipse cx="45" cy="134" rx="28" ry="5.5" fill="#c18d49"/>
        <ellipse cx="45" cy="132.5" rx="24" ry="4.2" fill="#e5b977" opacity=".65"/>
        ${segments}
        ${flame}
        <g opacity=".7">
          <path d="M74 122C79 116 84 117 85 122C83 119 79 119 76 124Z" fill="#2f735f"/>
          <path d="M72 124C75 129 80 131 84 129C80 128 77 126 75 123Z" fill="#255e50"/>
          <circle cx="78" cy="126" r="2.2" fill="#d05a4c"/>
          <circle cx="82" cy="123" r="1.6" fill="#ed7d69"/>
        </g>
        <circle cx="16" cy="54" r="1" fill="#f6dca5" opacity=".35"/>
        <circle cx="71" cy="32" r="1.3" fill="#f6dca5" opacity=".32"/>
        <path d="M13 88l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9Z" fill="#f6dca5" opacity=".26"/>
      </svg>`;
  }

  /**
   * 欢迎页的水晶球：里面有小屋、松树、雪地和礼物。
   */
  function globeSVG(lang) {
    const isEn = lang === 'en';
    const aria = isEn
      ? 'A snow globe containing a little snowy house, pine trees, and several Christmas gifts'
      : '一只水晶球，里面是雪夜小屋、松树与几件圣诞礼物';
    return `
      <svg class="welcome__globe" viewBox="0 0 560 610" role="img" aria-label="${aria}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="gl-sky" cx="47%" cy="28%" r="78%">
            <stop offset="0" stop-color="#2d6567"/>
            <stop offset=".42" stop-color="#153e45"/>
            <stop offset="1" stop-color="#061b23"/>
          </radialGradient>
          <radialGradient id="gl-snow-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#f8ead0" stop-opacity=".75"/>
            <stop offset="1" stop-color="#f8ead0" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="gl-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff1cc"/>
            <stop offset=".3" stop-color="#d6a65d"/>
            <stop offset=".62" stop-color="#f2d79e"/>
            <stop offset="1" stop-color="#9d6b35"/>
          </linearGradient>
          <linearGradient id="gl-mount-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#20525a"/>
            <stop offset="1" stop-color="#0d2b34"/>
          </linearGradient>
          <linearGradient id="gl-mount-near" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#194248"/>
            <stop offset="1" stop-color="#0a252d"/>
          </linearGradient>
          <linearGradient id="gl-house" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#654032"/>
            <stop offset="1" stop-color="#2d1d19"/>
          </linearGradient>
          <linearGradient id="gl-window" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffe9b0"/>
            <stop offset="1" stop-color="#f3a64b"/>
          </linearGradient>
          <linearGradient id="gl-wrap-red" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#d96658"/>
            <stop offset="1" stop-color="#963335"/>
          </linearGradient>
          <linearGradient id="gl-wrap-teal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#3f8e7c"/>
            <stop offset="1" stop-color="#1e504a"/>
          </linearGradient>
          <linearGradient id="gl-wrap-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#efbe6d"/>
            <stop offset="1" stop-color="#a77335"/>
          </linearGradient>
          <linearGradient id="gl-ribbon" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff6df"/>
            <stop offset=".5" stop-color="#f2d69f"/>
            <stop offset="1" stop-color="#c59c5e"/>
          </linearGradient>
          <linearGradient id="gl-base" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#253130"/>
            <stop offset=".5" stop-color="#101d1d"/>
            <stop offset="1" stop-color="#071214"/>
          </linearGradient>
          <linearGradient id="gl-plaque" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#193231"/>
            <stop offset="1" stop-color="#0a1a1b"/>
          </linearGradient>
          <linearGradient id="gl-snow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#f1faf7"/>
            <stop offset="1" stop-color="#bfd9d6"/>
          </linearGradient>
          <filter id="gl-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="18"/>
          </filter>
          <filter id="gl-soft" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="8"/>
          </filter>
          <clipPath id="gl-clip">
            <circle cx="280" cy="258" r="193"/>
          </clipPath>
        </defs>

        <ellipse cx="280" cy="585" rx="168" ry="22" fill="#000" opacity=".38" filter="url(#gl-blur)"/>

        <!-- 水晶球外圈柔光 -->
        <circle cx="280" cy="258" r="217" fill="none" stroke="#9ee2d7" stroke-width="1" opacity=".12"/>
        <circle cx="280" cy="258" r="204" fill="none" stroke="#f6e2b7" stroke-width="1.2" opacity=".16"/>

        <!-- 球内景色 -->
        <circle cx="280" cy="258" r="193" fill="url(#gl-sky)"/>
        <g clip-path="url(#gl-clip)">
          <path d="M78 174C140 112 208 122 256 150C310 181 360 134 486 164" fill="none" stroke="#7bd6c5" stroke-width="24" opacity=".11" filter="url(#gl-soft)"/>
          <path d="M86 220C154 170 224 180 270 202C328 230 396 180 482 210" fill="none" stroke="#94a0de" stroke-width="18" opacity=".08" filter="url(#gl-soft)"/>

          <g fill="#f7e9c8">
            <circle cx="144" cy="132" r="1.6" opacity=".62"/>
            <circle cx="196" cy="102" r="1.1" opacity=".55"/>
            <circle cx="242" cy="144" r="1.4" opacity=".45"/>
            <circle cx="322" cy="100" r="1.2" opacity=".56"/>
            <circle cx="384" cy="132" r="1.7" opacity=".44"/>
            <circle cx="424" cy="190" r="1.1" opacity=".48"/>
            <circle cx="128" cy="216" r="1.1" opacity=".38"/>
            <circle cx="402" cy="66" r="1" opacity=".38"/>
            <circle cx="162" cy="66" r="1" opacity=".3"/>
          </g>

          <circle cx="365" cy="160" r="64" fill="url(#gl-snow-glow)" opacity=".35"/>
          <circle cx="365" cy="160" r="31" fill="#f7e8c6" opacity=".9"/>
          <circle cx="354" cy="150" r="5" fill="#d9c296" opacity=".32"/>
          <circle cx="378" cy="172" r="7" fill="#d9c296" opacity=".24"/>

          <path d="M72 350 146 268 200 318 260 220 318 318 370 258 492 352V460H72Z" fill="url(#gl-mount-far)"/>
          <path d="M260 220 294 270 272 261 312 309 284 299 322 334 274 312 228 302 246 262 222 268Z" fill="#e4f0eb" opacity=".25"/>
          <path d="M370 258 396 292 380 287 410 324 392 319 424 346 382 329 356 322 366 293 346 296Z" fill="#e4f0eb" opacity=".18"/>
          <path d="M72 386C150 348 196 358 246 372C312 390 376 350 492 372V460H72Z" fill="#d9e8e2"/>
          <path d="M72 402C160 370 220 386 282 398C350 410 420 382 492 396V460H72Z" fill="#c2dbd7" opacity=".7"/>
          <path d="M72 426C150 404 224 420 300 424C370 430 434 414 492 420V460H72Z" fill="#0d2f35" opacity=".24"/>

          <g opacity=".92">
            <g transform="translate(110 312) scale(.98)">
              <path d="M0 88 27 0 54 88Z" fill="#174541"/>
              <path d="M27 12 43 58 36 55 48 86H18L29 64 22 66Z" fill="#e9f4f0" opacity=".32"/>
              <rect x="24" y="86" width="6" height="16" fill="#3a291f"/>
            </g>
            <g transform="translate(414 330) scale(.82)">
              <path d="M0 88 27 0 54 88Z" fill="#184843"/>
              <path d="M27 12 43 58 36 55 48 86H18L29 64 22 66Z" fill="#e9f4f0" opacity=".28"/>
              <rect x="24" y="86" width="6" height="16" fill="#3a291f"/>
            </g>
            <g transform="translate(392 368) scale(.64)">
              <path d="M0 88 27 0 54 88Z" fill="#143e3b"/>
              <path d="M27 12 43 58 36 55 48 86H18L29 64 22 66Z" fill="#e9f4f0" opacity=".25"/>
              <rect x="24" y="86" width="6" height="16" fill="#3a291f"/>
            </g>
          </g>

          <!-- 小屋 -->
          <g transform="translate(306 300)">
            <path d="M8 60c30-10 66-10 92 0" fill="none" stroke="#ffd57d" stroke-width="12" opacity=".12" filter="url(#gl-soft)"/>
            <rect x="0" y="22" width="86" height="58" rx="3" fill="url(#gl-house)"/>
            <path d="M-12 28 43 -10 98 28Z" fill="#2a1b18"/>
            <path d="M-12 28 43 -10 98 28 84 28 43 0 2 28Z" fill="#eff7f3" opacity=".8"/>
            <rect x="63" y="-10" width="13" height="27" fill="#2a1b18"/>
            <rect x="59" y="-15" width="21" height="7" rx="2" fill="#eff7f3" opacity=".75"/>
            <path d="M67 -17c1-11 7-14 8-20 3 6 3 11 1 16" fill="none" stroke="#eef5ee" stroke-width="3" opacity=".18" stroke-linecap="round"/>
            <path d="M22 36h19v22H22ZM50 36h19v22H50Z" fill="url(#gl-window)"/>
            <path d="M31.5 36v22M22 47h19M59.5 36v22M50 47h19" stroke="#3c2118" stroke-width="2"/>
            <rect x="35" y="59" width="18" height="21" rx="1.5" fill="#1d1210"/>
            <circle cx="48" cy="70" r="1.2" fill="#f0ca83"/>
            <path d="M-5 26h96" stroke="#f0f8f5" stroke-width="4" stroke-linecap="round" opacity=".32"/>
            <rect x="12" y="26" width="62" height="3" fill="#f2faf6" opacity=".18"/>
          </g>

          <!-- 远处小树与栅栏 -->
          <g opacity=".7">
            <path d="M280 399l8-22 8 22h-5l7 18h-20l7-18Z" fill="#143d3a"/>
            <path d="M396 386l7-18 7 18h-4l6 15h-18l6-15Z" fill="#143d3a"/>
            <path d="M98 414l8-20 8 20h-5l7 18h-20l7-18Z" fill="#123734"/>
            <path d="M116 372h2v24h-2zM132 370h2v26h-2zM110 379h26" stroke="#9c8b6d" stroke-width="2" opacity=".3" fill="none"/>
          </g>

          <!-- 礼物堆 -->
          <g>
            <g transform="translate(172 356)">
              <rect x="0" y="14" width="82" height="64" rx="8" fill="url(#gl-wrap-red)"/>
              <rect x="0" y="14" width="82" height="64" rx="8" fill="none" stroke="#fff" stroke-width="1" opacity=".13"/>
              <rect x="-4" y="2" width="90" height="23" rx="6" fill="#d36556"/>
              <rect x="-4" y="2" width="90" height="23" rx="6" fill="none" stroke="#fff" stroke-width="1" opacity=".16"/>
              <rect x="34" y="-4" width="14" height="82" rx="3.5" fill="url(#gl-ribbon)"/>
              <rect x="37" y="0" width="3" height="76" fill="#fff" opacity=".3"/>
              <rect x="0" y="9" width="82" height="7" fill="url(#gl-ribbon)" opacity=".9"/>
              <g transform="translate(41 -1)">
                <path d="M0 0C-8-11-21-14-25-6C-29 2-11 6 0 2Z" fill="#f4dcab"/>
                <path d="M0 0C8-11 21-14 25-6C29 2 11 6 0 2Z" fill="#f4dcab"/>
                <circle cx="0" cy="1" r="4.2" fill="#e8c486"/>
              </g>
              <path d="M8 7c13-4 29-4 41-1 12-3 21-2 29 0" fill="none" stroke="#f5fbf8" stroke-width="3.5" stroke-linecap="round" opacity=".38"/>
              <path d="M8 78h66" stroke="#fff" stroke-width="1" opacity=".08"/>
            </g>

            <g transform="translate(270 392)">
              <rect x="0" y="9" width="56" height="41" rx="6" fill="url(#gl-wrap-teal)"/>
              <rect x="-3" y="0" width="62" height="17" rx="4" fill="#4b9b88"/>
              <rect x="23" y="-4" width="10" height="54" rx="2.8" fill="url(#gl-ribbon)"/>
              <rect x="0" y="5" width="56" height="5" fill="url(#gl-ribbon)" opacity=".88"/>
              <g transform="translate(28 -2)">
                <path d="M0 0C-6-8-15-10-18-4C-21 2-8 4 0 1Z" fill="#f2d9a6"/>
                <path d="M0 0C6-8 15-10 18-4C21 2 8 4 0 1Z" fill="#f2d9a6"/>
                <circle cx="0" cy="1" r="3" fill="#e4c080"/>
              </g>
              <path d="M4 5c9-3 18-3 26-1 7-2 14-2 22 0" fill="none" stroke="#f5fbf8" stroke-width="2.8" stroke-linecap="round" opacity=".34"/>
            </g>

            <g transform="translate(126 389)">
              <rect x="0" y="10" width="47" height="34" rx="5" fill="url(#gl-wrap-gold)"/>
              <rect x="-2" y="2" width="51" height="14" rx="4" fill="#edc27a"/>
              <rect x="19" y="-1" width="8" height="46" rx="2" fill="url(#gl-ribbon)"/>
              <rect x="0" y="6" width="47" height="4" fill="url(#gl-ribbon)" opacity=".9"/>
              <g transform="translate(23 0)">
                <path d="M0 0C-5-7-13-8-15-3C-17 2-6 4 0 1Z" fill="#f4ddaa"/>
                <path d="M0 0C5-7 13-8 15-3C17 2 6 4 0 1Z" fill="#f4ddaa"/>
                <circle cx="0" cy="1" r="2.6" fill="#e3bd7d"/>
              </g>
              <path d="M4 4c6-2 12-2 17-1 5-1 11-1 16 0" fill="none" stroke="#f5fbf8" stroke-width="2.4" stroke-linecap="round" opacity=".32"/>
            </g>
          </g>

          <!-- 球内雪花 -->
          <g fill="#fff">
            <circle cx="138" cy="278" r="2.2" opacity=".7"/>
            <circle cx="184" cy="186" r="1.6" opacity=".55"/>
            <circle cx="302" cy="192" r="1.8" opacity=".6"/>
            <circle cx="404" cy="228" r="1.3" opacity=".4"/>
            <circle cx="240" cy="296" r="1.4" opacity=".45"/>
            <circle cx="432" cy="288" r="1.8" opacity=".5"/>
            <circle cx="164" cy="340" r="1.1" opacity=".4"/>
            <circle cx="344" cy="384" r="1.5" opacity=".55"/>
            <circle cx="200" cy="430" r="1.6" opacity=".55"/>
            <circle cx="318" cy="434" r="1.2" opacity=".5"/>
            <circle cx="450" cy="354" r="1.2" opacity=".4"/>
            <circle cx="102" cy="178" r="1.1" opacity=".4"/>
          </g>
        </g>

        <!-- 雪球边缘与玻璃高光 -->
        <circle cx="280" cy="258" r="193.5" fill="none" stroke="url(#gl-rim)" stroke-width="7"/>
        <circle cx="280" cy="258" r="199" fill="none" stroke="#fff2d0" stroke-width="1.2" opacity=".3"/>
        <path d="M139 187C166 126 221 94 270 88" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".16"/>
        <path d="M118 234C122 208 134 183 151 164" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".12"/>
        <path d="M414 358C429 337 438 313 441 289" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".09"/>

        <!-- 底座上的雪 -->
        <path d="M174 441C206 426 243 425 280 430C317 425 354 426 386 441C356 458 321 465 280 465C239 465 204 458 174 441Z" fill="url(#gl-snow)"/>
        <path d="M174 441C206 448 243 453 280 453C317 453 354 448 386 441C354 459 321 465 280 465C239 465 206 459 174 441Z" fill="#f3faf6" opacity=".8"/>

        <!-- 底座 -->
        <path d="M194 444C210 478 240 495 280 495C320 495 350 478 366 444L361 463C345 488 316 500 280 500C244 500 215 488 199 463Z" fill="#0b191a"/>
        <path d="M194 444C210 478 240 495 280 495C320 495 350 478 366 444" fill="none" stroke="url(#gl-rim)" stroke-width="5.5" stroke-linecap="round"/>
        <rect x="214" y="492" width="132" height="78" rx="24" fill="url(#gl-base)" stroke="#b88848" stroke-width="1.5"/>
        <rect x="222" y="500" width="116" height="62" rx="19" fill="url(#gl-plaque)" stroke="rgba(232,197,129,.24)" stroke-width="1"/>
        ${isEn ? `
          <text x="280" y="519" text-anchor="middle" fill="#f2d7a1" font-family="'Cormorant Garamond','Times New Roman',serif" font-size="11.5" letter-spacing="1.7">SNOWMELT</text>
          <text x="280" y="532" text-anchor="middle" fill="#f2d7a1" font-family="'Cormorant Garamond','Times New Roman',serif" font-size="10" letter-spacing="2.2">SWAP</text>
          <path d="M246 541h68" stroke="rgba(232,197,129,.32)" stroke-width="1"/>
        ` : `
          <text x="280" y="526" text-anchor="middle" fill="#f2d7a1" font-family="'Songti SC','STSong','Noto Serif SC',serif" font-size="19" letter-spacing="4">融雪交换</text>
          <path d="M240 538h80" stroke="rgba(232,197,129,.32)" stroke-width="1"/>
        `}
        <text x="280" y="551" text-anchor="middle" fill="rgba(191,213,205,.62)" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="6.2" letter-spacing="1.7">MERRY &amp; BRIGHT</text>

        <!-- 底座两侧的冬青 -->
        <g transform="translate(208 536) rotate(-18)">
          <path d="M0 0C-13-13-25-10-27-1C-15 2-7 3 0 0Z" fill="#2e725e"/>
          <path d="M0 0C6-15 18-17 24-10C16 0 8 4 0 0Z" fill="#3d8870"/>
          <path d="M0 0C-12 6-17 16-12 22C-3 17 1 8 0 0Z" fill="#245c4e"/>
          <circle cx="2" cy="-5" r="4" fill="#c75549"/>
          <circle cx="10" cy="-9" r="2.8" fill="#e27e68"/>
        </g>
        <g transform="translate(352 536) rotate(18)">
          <path d="M0 0C13-13 25-10 27-1C15 2 7 3 0 0Z" fill="#2e725e"/>
          <path d="M0 0C-6-15-18-17-24-10C-16 0-8 4 0 0Z" fill="#3d8870"/>
          <path d="M0 0C12 6 17 16 12 22C3 17-1 8 0 0Z" fill="#245c4e"/>
          <circle cx="-2" cy="-5" r="4" fill="#c75549"/>
          <circle cx="-10" cy="-9" r="2.8" fill="#e27e68"/>
        </g>
      </svg>`;
  }

  root.SnowSwapArt = {
    PLAYER_STYLES,
    GIFT_PALETTES,
    giftArtSVG,
    candleSVG,
    globeSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);
