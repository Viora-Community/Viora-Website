/* Viora anime-style characters, drawn as SVG.
   Every character is an original design made of option ids (hair, eyes, outfit, accessory, expression, aura).
   The server owns the option list and the prices; this file only turns ids into a picture, so it is safe to call
   with any look: unknown ids fall back to the first option and colours are checked before they reach the markup. */
(() => {
  'use strict';
  const SKIN = '#ffe3d2', SKIN_SHADE = '#f1c3ad', INK = '#2a2236';
  let counter = 0;

  const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const hex = (v, fallback) => (isHex(v) ? v : fallback);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** Mix a colour towards black (amount < 0) or white (amount > 0). */
  function shade(color, amount) {
    const n = parseInt(color.slice(1), 16);
    const mix = channel => Math.round(amount < 0 ? channel * (1 + amount) : channel + (255 - channel) * amount);
    const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  const pick = (list, id) => (Array.isArray(list) && (list.find(o => o && o.id === id) || list[0])) || {};

  /* ---------- hair ---------- */
  const BANGS = 'M52 112Q48 56 100 50Q152 56 148 112Q142 86 124 78Q112 96 100 92Q88 96 76 78Q58 86 52 112Z';
  const SPIKY = 'M52 112Q46 62 66 44L72 26L86 48L100 18L114 48L130 26L134 44Q154 62 148 112Q140 86 124 80L114 98L100 82L86 98L76 80Q60 86 52 112Z';
  const BACK = {
    bob: 'M50 112Q48 58 100 54Q152 58 150 112L152 152Q128 164 100 160Q72 164 48 152Z',
    long: 'M48 112Q46 56 100 52Q154 56 152 112L162 236Q132 228 126 198L74 198Q68 228 38 236Z',
    twin: 'M54 112Q52 60 100 56Q148 60 146 112L146 134Q122 124 100 126Q78 124 54 134Z',
    spiky: 'M52 112Q50 64 100 58Q150 64 148 112L148 134Q122 124 100 126Q78 124 52 134Z'
  };
  const TAILS = 'M60 90Q14 98 22 176Q28 208 46 222Q44 172 64 136ZM140 90Q186 98 178 176Q172 208 154 222Q156 172 136 136Z';

  function backHair(style, c, dark) {
    let out = `<path d="${BACK[style] || BACK.bob}" fill="${dark}"/>`;
    if (style === 'twin') out += `<path d="${TAILS}" fill="${c}"/><path d="${TAILS}" fill="${dark}" opacity=".25"/>`;
    return out;
  }

  function frontHair(style, c, dark, light) {
    const shape = style === 'spiky' ? SPIKY : BANGS;
    const gloss = style === 'spiky' ? 'M76 58Q100 40 124 58' : 'M70 70Q100 56 130 70';
    let out = `<path d="${shape}" fill="${c}"/><path d="${shape}" fill="${dark}" opacity=".18"/>`;
    out += `<path d="${gloss}" fill="none" stroke="${light}" stroke-width="5" stroke-linecap="round" opacity=".55"/>`;
    if (style === 'twin') out += `<circle cx="58" cy="92" r="6" fill="#fff"/><circle cx="142" cy="92" r="6" fill="#fff"/><circle cx="58" cy="92" r="3" fill="${dark}"/><circle cx="142" cy="92" r="3" fill="${dark}"/>`;
    return out;
  }

  /* ---------- face ---------- */
  function eye(cx, iris, uid, kind) {
    const lash = `<path d="M${cx - 12} 111Q${cx} 104 ${cx + 12} 111" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/>`;
    if (kind === 'wink') return `<path d="M${cx - 11} 121Q${cx} 111 ${cx + 11} 121" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>`;
    const tall = kind === 'wow' ? 15 : 12.5;
    const clip = kind === 'cool' ? ` clip-path="url(#${uid}-lid)"` : '';
    const topLash = kind === 'cool' ? `<path d="M${cx - 12} 115L${cx + 12} 113" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>` : lash;
    return `<g${clip}><ellipse cx="${cx}" cy="120" rx="10" ry="${tall}" fill="url(#${uid}-iris-${cx})"/><ellipse cx="${cx}" cy="121" rx="4.8" ry="${tall - 5}" fill="${INK}"/></g>`
      + `<circle cx="${cx - 3.5}" cy="${kind === 'wow' ? 113 : 115}" r="3.4" fill="#fff"/><circle cx="${cx + 3.5}" cy="${kind === 'wow' ? 127 : 126}" r="1.6" fill="#fff" opacity=".9"/>${topLash}`;
  }

  function face(expression, iris, uid, browColor) {
    const kind = ['smile', 'cool', 'wink', 'wow'].includes(expression) ? expression : 'smile';
    const brows = {
      smile: `M69 99Q80 94 91 99M109 99Q120 94 131 99`, cool: `M69 96L91 100M109 100L131 96`,
      wink: `M69 99Q80 94 91 99M109 98Q120 92 131 98`, wow: `M69 91Q80 85 91 91M109 91Q120 85 131 91`
    }[kind];
    const mouth = {
      smile: `<path d="M90 140Q100 153 110 140Z" fill="#d6536a" stroke="#b83f56" stroke-width="2" stroke-linejoin="round"/><path d="M95 142Q100 146 105 142" fill="#ff9fb0"/>`,
      cool: `<path d="M92 145L108 145" stroke="#b83f56" stroke-width="3" stroke-linecap="round"/>`,
      wink: `<path d="M88 140Q94 148 100 141Q106 148 112 140" fill="none" stroke="#b83f56" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
      wow: `<ellipse cx="100" cy="145" rx="5" ry="7" fill="#d6536a" stroke="#b83f56" stroke-width="2"/>`
    }[kind];
    const rightKind = kind === 'wink' ? 'wink' : kind;
    return `<g class="av-eyes">${eye(80, iris, uid, kind === 'wink' ? 'smile' : kind)}${eye(120, iris, uid, rightKind)}</g>`
      + `<path d="${brows}" fill="none" stroke="${browColor}" stroke-width="3" stroke-linecap="round"/>`
      + `<path d="M100 131l1.6 3.2" stroke="${SKIN_SHADE}" stroke-width="2" stroke-linecap="round"/>${mouth}`
      + `<ellipse cx="66" cy="134" rx="8" ry="4.6" fill="#ff8fa3" opacity=".38"/><ellipse cx="134" cy="134" rx="8" ry="4.6" fill="#ff8fa3" opacity=".38"/>`;
  }

  /* ---------- outfit ---------- */
  function body(outfit, main, trim) {
    const darker = shade(main, -0.22);
    let out = `<rect x="92" y="148" width="16" height="22" rx="6" fill="${SKIN_SHADE}"/>`
      + `<path d="M56 182Q100 160 144 182L156 250L44 250Z" fill="${main}"/><path d="M56 182Q100 160 144 182L148 200Q100 180 52 200Z" fill="${darker}" opacity=".5"/>`
      + `<path d="M82 164L100 192L118 164L128 170L100 208L72 170Z" fill="${trim}"/>`;
    const id = outfit.id;
    if (id === 'academy') out += `<path d="M100 192L93 206L100 232L107 206Z" fill="#d93a52"/><path d="M96 190h8l-1.5 7h-5z" fill="#b92c43"/>`;
    else if (id === 'street') out += `<path d="M90 200v30M110 200v30" stroke="${trim}" stroke-width="3" stroke-linecap="round"/><circle cx="90" cy="232" r="3" fill="${trim}"/><circle cx="110" cy="232" r="3" fill="${trim}"/>`;
    else if (id === 'kimono') out += `<rect x="44" y="214" width="112" height="20" fill="${trim}"/><rect x="44" y="218" width="112" height="3" fill="${darker}" opacity=".35"/><path d="M100 208L100 234" stroke="${darker}" stroke-width="2"/>`;
    else if (id === 'tech') out += `<path d="M62 190L56 250M138 190L144 250" stroke="${trim}" stroke-width="3" opacity=".9"/><path d="M100 208V246" stroke="${trim}" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>`;
    else if (id === 'mage') out += `<path d="M100 214l4 8 9 1-6.500 6 2 9-8.500-4.500-8.500 4.500 2-9-6.500-6 9-1z" fill="${trim}"/>`;
    else out += `<circle cx="100" cy="214" r="5" fill="${trim}"/><circle cx="100" cy="232" r="5" fill="${trim}"/><path d="M60 196Q100 216 140 196" fill="none" stroke="${trim}" stroke-width="2.6" opacity=".8"/>`;
    return out;
  }

  /* ---------- accessories ---------- */
  function accessory(id, hair, dark, trim) {
    const under = [], over = [];
    if (id === 'catears') {
      under.push(`<path d="M58 76L52 28L92 54Z" fill="${hair}"/><path d="M142 76L148 28L108 54Z" fill="${hair}"/><path d="M63 66L60 40L82 54Z" fill="#ffb3c6"/><path d="M137 66L140 40L118 54Z" fill="#ffb3c6"/>`);
    } else if (id === 'ribbon') {
      over.push(`<path d="M134 62C114 42 104 62 118 72Z" fill="${trim}"/><path d="M134 62C154 42 164 62 150 72Z" fill="${trim}"/><circle cx="134" cy="63" r="6" fill="${shade(trim, -0.2)}"/>`);
    } else if (id === 'headphones') {
      over.push(`<path d="M54 114Q50 40 100 40Q150 40 146 114" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><rect x="42" y="100" width="16" height="36" rx="8" fill="${trim}"/><rect x="142" y="100" width="16" height="36" rx="8" fill="${trim}"/><rect x="46" y="106" width="8" height="24" rx="4" fill="${INK}" opacity=".55"/><rect x="146" y="106" width="8" height="24" rx="4" fill="${INK}" opacity=".55"/>`);
    } else if (id === 'halo') {
      over.push(`<ellipse class="av-halo" cx="100" cy="30" rx="34" ry="9" fill="none" stroke="#ffd86b" stroke-width="5"/><ellipse cx="100" cy="30" rx="34" ry="9" fill="none" stroke="#fff6c9" stroke-width="1.6"/>`);
    } else if (id === 'visor') {
      over.push(`<rect x="58" y="103" width="84" height="30" rx="14" fill="${trim}" opacity=".26" stroke="${trim}" stroke-width="2.4"/><path d="M68 110Q100 104 132 110" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".65"/>`);
    }
    return { under: under.join(''), over: over.join('') };
  }

  /* ---------- aura ---------- */
  const AURA_COLOR = { sakura: '#ff9ec7', stars: '#ffd86b', flame: '#ff7a3d', frost: '#7fe3ff' };
  const SPOTS = [[26, 70], [172, 56], [18, 140], [182, 130], [40, 214], [166, 210], [100, 14], [30, 30], [178, 190]];
  const star = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

  function aura(id, uid) {
    const color = AURA_COLOR[id];
    if (!color) return '';
    let parts = '';
    SPOTS.forEach(([x, y], i) => {
      const d = `style="--d:${(i * 0.55).toFixed(2)}s"`;
      if (id === 'sakura') parts += `<path class="av-p" ${d} d="M${x} ${y}q4-7 8 0q-4 7-8 0z" fill="${color}"/>`;
      else if (id === 'stars') parts += `<path class="av-p" ${d} d="${star(x, y, 6 + (i % 3) * 2)}" fill="${color}"/>`;
      else if (id === 'flame') parts += `<path class="av-p" ${d} d="M${x} ${y + 16}C${x - 9} ${y + 8} ${x - 4} ${y - 2} ${x} ${y - 10}C${x + 4} ${y - 2} ${x + 9} ${y + 8} ${x} ${y + 16}Z" fill="${i % 2 ? '#ffb02e' : color}"/>`;
      else parts += `<path class="av-p" ${d} d="M${x} ${y - 8}L${x + 5} ${y}L${x} ${y + 8}L${x - 5} ${y}Z" fill="${i % 2 ? '#e8fbff' : color}"/>`;
    });
    return `<circle cx="100" cy="126" r="94" fill="url(#${uid}-glow)"/><g class="av-aura av-${id}">${parts}</g>`
      + `<defs><radialGradient id="${uid}-glow"><stop offset="35%" stop-color="${color}" stop-opacity="0"/><stop offset="75%" stop-color="${color}" stop-opacity=".34"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>`;
  }

  /**
   * Draws one character.
   * @param look    option ids: hairStyle, hairColor, eyeColor, outfit, accessory, expression, aura
   * @param options the option lists the server sent (CHARACTER_OPTIONS)
   * @param meta    { label } used as the picture's accessible name
   */
  function render(look = {}, options = {}, meta = {}) {
    const uid = 'av' + (++counter);
    const style = BACK[look.hairStyle] ? look.hairStyle : (options.hairStyle?.[0]?.id || 'bob');
    const hair = hex(pick(options.hairColor, look.hairColor).hex, '#9b7bff');
    const iris = hex(pick(options.eyeColor, look.eyeColor).hex, '#2f9bff');
    const outfit = pick(options.outfit, look.outfit);
    const main = hex(outfit.main, '#26346b'), trim = hex(outfit.trim, '#f4f6ff');
    const dark = shade(hair, -0.3), light = shade(hair, 0.55);
    const acc = accessory(look.accessory, hair, dark, trim);
    const auraId = look.aura;
    const gradient = x => `<linearGradient id="${uid}-iris-${x}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(iris, -0.25)}"/><stop offset=".55" stop-color="${iris}"/><stop offset="1" stop-color="${shade(iris, 0.45)}"/></linearGradient>`;
    return `<svg class="av" viewBox="0 0 200 250" role="img" aria-label="${esc(meta.label || 'Character')}" xmlns="http://www.w3.org/2000/svg">`
      + `<defs>${gradient(80)}${gradient(120)}<clipPath id="${uid}-lid"><rect x="0" y="113" width="200" height="60"/></clipPath></defs>`
      + aura(auraId, uid)
      + `<g class="av-body">${backHair(style, hair, dark)}${body(outfit, main, trim)}`
      + `<ellipse cx="55" cy="118" rx="6" ry="9" fill="${SKIN}"/><ellipse cx="145" cy="118" rx="6" ry="9" fill="${SKIN}"/>`
      + `<path d="M56 112Q56 74 100 70Q144 74 144 112Q144 160 100 160Q56 160 56 112Z" fill="${SKIN}"/>`
      + `<path d="M62 142Q100 170 138 142Q132 160 100 162Q68 160 62 142Z" fill="${SKIN_SHADE}" opacity=".35"/>`
      + acc.under + face(look.expression, iris, uid, dark) + frontHair(style, hair, dark, light) + acc.over + `</g></svg>`;
  }

  /** A character's own look with the account's saved changes on top. */
  const lookOf = (item, saved) => ({ ...(item?.look || {}), ...(saved || {}) });

  window.VioraAnime = { render, lookOf, shade };
})();
