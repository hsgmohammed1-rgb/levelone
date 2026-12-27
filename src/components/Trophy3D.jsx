import React, { useMemo } from 'react';
import { CATEGORIES } from '../lib/constants';

const INK = '#140905';
const VB = '-6 -8 212 248';

const P2 = (d, f, w = 3, x = '') =>
  `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" ${x}/>`;
const CI = (x, y, r, f, w = 3, x2 = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${INK}" stroke-width="${w}">${x2}</circle>`;
const spin = (x, y, s, dir = 1) =>
  `<animateTransform attributeName="transform" type="rotate" from="0 ${x} ${y}" to="${360 * dir} ${x} ${y}" dur="${s}s" repeatCount="indefinite"/>`;
const an = (a, v, s, b = 0) =>
  `<animate attributeName="${a}" values="${v}" dur="${s}s" begin="${b}s" repeatCount="indefinite"/>`;
const mv = (type, v, s, b = 0) =>
  `<animateTransform attributeName="transform" type="${type}" values="${v}" dur="${s}s" begin="${b}s" repeatCount="indefinite"/>`;
const beat = (x, y, v, s, inner) =>
  `<g transform="translate(${x} ${y})"><g>${mv('scale', v, s)}<g transform="translate(${-x} ${-y})">${inner}</g></g></g>`;
const starD = (x, y, R, r, n = 5) =>
  'M' +
  [...Array(n * 2)]
    .map((_, i) => {
      const a = (i * Math.PI) / n - Math.PI / 2;
      const q = i % 2 ? r : R;
      return (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1);
    })
    .join('L') +
  'Z';
const gearD = (x, y, r, n) =>
  'M' +
  [...Array(n * 4)]
    .map((_, i) => {
      const a = ((i - 0.5) * Math.PI) / (n * 2);
      const q = i % 4 < 2 ? r : r * 0.8;
      return (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1);
    })
    .join('L') +
  'Z';
const twinkle = (x, y, s, b) =>
  `<path d="${starD(x, y, s, s * 0.25, 4)}" fill="#fff">${an('opacity', '0;1;0', 1.8, b)}</path>`;
const wings = (f) =>
  [1, -1]
    .map(
      (k) =>
        `<g transform="translate(100 0) scale(${k} 1)"><g>${mv('rotate', '0 40 110;-9 40 110;0 40 110', 1.6)}${P2(
          'M40 112C62 100 76 70 98 40C96 58 92 66 84 74C94 72 96 70 99 68C94 84 86 90 76 94C86 95 90 93 94 91C86 108 72 112 64 114C72 118 76 118 82 117C70 132 52 128 38 126Z',
          f
        )}<path d="M46 116Q70 104 86 76M46 122Q68 118 82 104" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none"/></g></g>`
    )
    .join('');
const stem = (y, f) => P2(`M84 ${y}H116L108 ${(y + 188) / 2}L120 188H80L92 ${(y + 188) / 2}Z`, f);
const base = (i) =>
  P2('M62 196H138L148 222H52Z', '#1d1210') +
  P2('M70 186H130V197H70Z', `url(#m${i})`) +
  P2('M42 221H158V235H42Z', `url(#m${i})`) +
  `<rect x="72" y="202" width="56" height="15" rx="3" fill="url(#gold)" stroke="${INK}" stroke-width="2"/><path d="${starD(
    100,
    209.5,
    6,
    2.6
  )}${starD(84, 209.5, 3.5, 1.5)}${starD(116, 209.5, 3.5, 1.5)}" fill="#3a1d05"/><path d="M48 225H152" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>`;

const HEART = 'M100 168C40 128 20 94 32 64C46 32 88 34 100 64C112 34 154 32 168 64C180 94 160 128 100 168Z';
const HAT = 'M52 76C24 66 12 46 20 28C44 30 66 40 80 50L100 10L120 50C134 40 156 30 180 28C188 46 176 66 148 76Z';
const BUB = 'M58 34H142Q174 34 174 66V106Q174 138 142 138H122L100 170L80 138H58Q26 138 26 106V66Q26 34 58 34Z';
const SHIELD = 'M100 18L166 42V96C166 136 138 160 100 174C62 160 34 136 34 96V42Z';
const BULB = 'M100 22C62 22 42 50 42 82C42 108 66 120 74 144H126C134 120 158 108 158 82C158 50 138 22 100 22Z';
const CUP = 'M44 66H156C156 120 130 144 108 150H92C70 144 44 120 44 66Z';
const HEX = 'M100 18L168 57V135L100 174L32 135V57Z';
const CROWN = 'M34 140L18 46L62 86L100 18L138 86L182 46L166 140V160H34Z';

export const TROPHY_DEFS = {
  1: {
    d: 'M100 34A62 62 0 1 1 99.9 34Z',
    back: (f) => wings(f),
    body: (f) =>
      stem(152, f) +
      P2('M90 20H110V38H90Z', f) +
      P2('M82 12H118V23H82Z', f) +
      P2('M140 40L154 28L166 40L154 52Z', f) +
      CI(100, 96, 63, f),
    art: () => `<circle cx="100" cy="96" r="55" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 10">${spin(100, 96, 12)}</circle>`,
    em: () =>
      CI(100, 96, 46, '#082624') +
      [...Array(12)]
        .map((_, i) => `<path d="M100 55V${i % 3 ? 60 : 65}" stroke="#a8fff4" stroke-width="${i % 3 ? 2 : 4}" transform="rotate(${i * 30} 100 96)"/>`)
        .join('') +
      `<path d="M100 96V74" stroke="#fff" stroke-width="7" stroke-linecap="round">${spin(100, 96, 18)}</path><path d="M100 96V60" stroke="#2fd6c8" stroke-width="4.5" stroke-linecap="round">${spin(100, 96, 3)}</path>` +
      CI(100, 96, 6, '#fff', 2) +
      CI(132, 128, 11, '#3dff7a', 3, an('r', '9;13;9', 1.2)),
  },
  2: {
    d: HEART,
    back: (f) => wings(f) + `<ellipse cx="100" cy="20" rx="30" ry="8" fill="none" stroke="url(#gold)" stroke-width="6">${an('cy', '20;14;20', 2)}</ellipse>`,
    body: (f) => stem(158, f) + P2(HEART, f, 4),
    art: () => `<path d="M32 64L66 82L100 64L134 82L168 64M66 82L100 168L134 82M66 82L52 122M134 82L148 122" stroke="#fff" stroke-opacity=".45" stroke-width="2" fill="none"/>`,
    em: () =>
      beat(
        100,
        96,
        '1;1.18;1;1.12;1;1',
        1.2,
        P2('M100 130C66 108 58 90 66 76C76 62 94 66 100 80C106 66 124 62 134 76C142 90 134 108 100 130Z', '#fff', 4) +
          `<path d="M70 96H86L92 84L102 112L110 92L115 96H130" fill="none" stroke="#e0145a" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>`
      ) +
      [[40, 0], [158, 0.7], [70, 1.3], [136, 1.9]]
        .map(
          ([x, b]) =>
            `<g opacity="0">${an('opacity', '0;1;0', 2.4, b)}${mv('translate', '0 0;0 -55', 2.4, b)}<path d="M${x} 66c-12-8-8-18 0-12c8-6 12 4 0 12z" fill="#ffd1df" stroke="${INK}" stroke-width="1.5"/></g>`
        )
        .join(''),
  },
  3: {
    d: HAT,
    back: () => '',
    body: (f) =>
      stem(156, f) +
      P2(HAT, f) +
      CI(100, 102, 60, f) +
      [[20, 28], [100, 10], [180, 28]]
        .map(
          ([x, y], i) =>
            `<g>${mv('rotate', `-14 ${x} ${y};14 ${x} ${y};-14 ${x} ${y}`, 0.9, i * 0.2)}${CI(x, y + 4, 10, 'url(#gold)')}<circle cx="${x}" cy="${y + 8}" r="2.5" fill="${INK}"/></g>`
        )
        .join(''),
    art: () => `<path d="M52 72Q100 52 148 72" stroke="url(#gold)" stroke-width="7" fill="none"/>`,
    em: () =>
      `<g>${mv('translate', '0 0;0 -5;0 1;0 -4;0 0', 0.8)}<path d="M62 92Q74 76 86 92M114 92Q126 76 138 92" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
      P2('M58 106H142C140 138 122 154 100 154C78 154 60 138 58 106Z', '#3a0a12', 4) +
      P2('M62 108H138L134 118H66Z', '#fff', 2) +
      P2('M76 142Q100 122 124 142Q100 160 76 142Z', '#ff5a7a', 2) +
      `</g>` +
      [50, 150]
        .map(
          (x, i) =>
            `<path d="M${x} 92q-9 13 0 18q9-5 0-18z" fill="#6fd6ff" stroke="${INK}" stroke-width="2">${mv('translate', `0 0;${i ? 16 : -16} 26`, 0.9)}${an('opacity', '1;0', 0.9)}</path>`
        )
        .join('') +
      [[30, 126, 0], [172, 120, 0.8]]
        .map(
          ([x, y, b]) =>
            `<text x="${x}" y="${y}" font-family="Lalezar,Cairo" font-size="24" fill="#fff" stroke="${INK}" stroke-width="4" paint-order="stroke" text-anchor="middle">ههه${an('opacity', '0;1;0', 1.6, b)}${mv('translate', '0 8;0 -18', 1.6, b)}</text>`
        )
        .join(''),
  },
  4: {
    d: BUB,
    back: () =>
      [[16, 30, 1], [184, 30, -1]]
        .map(
          ([x, y, k], i) =>
            `<g transform="translate(${x} ${y}) scale(${k} 1)">${P2('M10 0L-12 38H2L-8 72L26 26H10L22 0Z', 'url(#gold)')}${an('opacity', '1;.25;1;1', 0.9, i * 0.45)}</g>`
        )
        .join(''),
    body: (f) => stem(160, f) + P2(BUB, f, 4),
    art: () => `<path d="M40 70Q40 48 62 46H120" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".6" fill="none"/>`,
    em: () =>
      `<rect x="46" y="56" width="108" height="42" rx="21" fill="#fff" stroke="${INK}" stroke-width="4"/>` +
      [76, 100, 124].map((x, i) => `<circle cx="${x}" cy="77" r="8" fill="#1457b8">${an('cy', '77;66;77;77', 0.9, i * 0.15)}</circle>`).join('') +
      [0, 1, 2, 3, 4, 5]
        .map(
          (i) =>
            `<rect x="${48 + i * 18}" y="108" width="14" height="14" rx="3" fill="#0b2a55" stroke="#fff" stroke-width="1.5">${an('fill', '#0b2a55;#ffd23f;#0b2a55;#0b2a55', 0.9, ((i * 5) % 6) * 0.15)}</rect>`
        )
        .join('') +
      `<rect x="66" y="126" width="68" height="8" rx="3" fill="#fff"/>` +
      P2(starD(168, 30, 20, 9, 8), '#ff4d5e', 3) +
      `<text x="168" y="37" font-family="Lalezar" font-size="20" fill="#fff" text-anchor="middle">99</text>`,
  },
  5: {
    d: SHIELD,
    back: (f) =>
      [[40, 52, 30, 10, 7, 1], [162, 128, 28, 9, 6, -1], [36, 134, 20, 8, 4, -1]]
        .map(([x, y, r, n, s, k]) => `<g>${spin(x, y, s, k)}${P2(gearD(x, y, r, n), f)}${CI(x, y, r * 0.3, INK)}</g>`)
        .join(''),
    body: (f) => stem(160, f) + P2(SHIELD, f, 4),
    art: () => `<path d="M100 29L156 49V96C156 130 132 150 100 163C68 150 44 130 44 96V49Z" fill="#161b28" stroke="#fff" stroke-width="2"/>`,
    em: () =>
      `<g>${spin(90, 102, 7)}${P2(gearD(90, 102, 34, 10), 'url(#m5)')}${CI(90, 102, 11, '#161b28')}</g><g>${spin(128, 72, 4.4, -1)}${P2(gearD(128, 72, 22, 8), 'url(#gold)')}${CI(128, 72, 7, '#161b28')}</g>` +
      beat(100, 142, '1;1.25;1', 1.5, P2(starD(100, 142, 15, 6.5), '#fff', 2.5)) +
      twinkle(62, 58, 10, 0.3),
  },
  6: {
    d: BULB,
    back: () =>
      `<g>${mv('translate', '0 0;0 -3;0 0', 2)}${[...Array(9)]
        .map((_, i) => `<path d="M100 10V-4" stroke="#ffe98a" stroke-width="5" stroke-linecap="round" transform="rotate(${-100 + i * 25} 100 84)">${an('opacity', '.2;1;.2', 1.2, i * 0.1)}</path>`)
        .join('')}</g>`,
    body: (f) => stem(168, f) + P2(BULB, f, 4) + [144, 155, 166].map((y) => P2(`M76 ${y}H124V${y + 9}H76Z`, 'url(#silver)')).join(''),
    art: () => `<path d="M56 74Q60 40 92 34" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".65" fill="none"/>`,
    em: () =>
      CI(100, 84, 36, '#2a0f55') +
      beat(100, 82, '.9;1.12;.9', 1.4, P2(starD(100, 82, 27, 9, 4), '#fff3a0', 2.5)) +
      `<path d="M88 144L90 108M112 144L110 108" stroke="#fff" stroke-width="3"/><g transform="rotate(-18 100 94)"><path id="orb" d="M16 94A84 25 0 1 0 184 94" fill="none" stroke="#fff" stroke-width="4"/><path d="M16 94A84 25 0 0 1 184 94" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 7" opacity=".5"/><circle r="10" fill="url(#gold)" stroke="${INK}" stroke-width="3"><animateMotion dur="3.2s" repeatCount="indefinite" path="M16 94A84 25 0 1 0 184 94A84 25 0 1 0 16 94"/></circle></g>` +
      twinkle(60, 60, 8, 0) +
      twinkle(142, 108, 7, 0.9),
  },
  7: {
    d: CUP,
    back: () =>
      [[42, 30, '#ffd23f', 0], [100, 18, '#2fd6c8', 0.5], [160, 32, '#ff4d7d', 1]]
        .map(
          ([x, y, c, b]) =>
            `<g transform="translate(${x} ${y})"><g>${mv('scale', '.1;1.15;1.3', 1.5, b)}${an('opacity', '1;1;0', 1.5, b)}${[...Array(10)]
              .map((_, i) => `<path d="M0 -10V-24" stroke="${c}" stroke-width="4" stroke-linecap="round" transform="rotate(${i * 36})"/>`)
              .join('')}</g></g>`
        )
        .join(''),
    body: (f) =>
      `<path d="M48 78C14 74 16 124 72 130M152 78C186 74 184 124 128 130" fill="none" stroke="${INK}" stroke-width="15"/><path d="M48 78C14 74 16 124 72 130M152 78C186 74 184 124 128 130" fill="none" stroke="${f}" stroke-width="9"/>` +
      stem(148, f) +
      P2(CUP, f, 4) +
      P2('M38 54H162V68H38Z', f),
    art: () =>
      `<path d="M40 56Q100 82 160 56" fill="none" stroke="${INK}" stroke-width="2"/>` +
      [[54, 61, '#2fd6c8'], [72, 66, '#ffd23f'], [90, 68, '#ff4d7d'], [108, 68, '#fff'], [126, 66, '#2fd6c8'], [144, 61, '#ffd23f']]
        .map(([x, y, c]) => P2(`M${x - 7} ${y}h14l-7 15z`, c, 2))
        .join(''),
    em: () =>
      `<rect x="70" y="86" width="60" height="50" rx="7" fill="#fff" stroke="${INK}" stroke-width="3.5"/><path d="M70 100V93Q70 86 77 86H123Q130 86 130 93V100Z" fill="#d61f3c" stroke="${INK}" stroke-width="3"/><path d="M84 80V92M116 80V92" stroke="url(#silver)" stroke-width="6" stroke-linecap="round"/>` +
      beat(100, 118, '1;1.25;1', 1, P2(starD(100, 118, 15, 6.5), 'url(#gold)', 2.5)),
  },
  8: {
    d: HEX,
    back: (f) =>
      [[22, 96], [178, 96], [100, 8]].map(([x, y], i) => CI(x, y, 11, f, 3, an('r', '9;14;9', 1.5, i * 0.5))).join('') +
      `<path d="M22 96L100 8L178 96" fill="none" stroke="#a9ffcf" stroke-width="3" stroke-dasharray="6 8">${an('stroke-dashoffset', '28;0', 1)}</path>`,
    body: (f) => stem(160, f) + P2(HEX, f, 4),
    art: () => `<path d="M100 31L157 64V128L100 161L43 128V64Z" fill="#052e1b" stroke="#fff" stroke-width="2"/>`,
    em: () =>
      `<g>${mv('translate', '-12 0;0 0;0 0;-12 0', 1.8)}${P2('M54 68H100V87C114 80 120 88 120 96C120 104 114 112 100 105V124H54Z', '#fff', 3.5)}</g><g>${mv('translate', '12 0;0 0;0 0;12 0', 1.8)}${P2('M100 68H146V124H100V105C114 112 120 104 120 96C120 88 114 80 100 87Z', 'url(#gold)', 3.5)}</g><g opacity="0">${an('opacity', '0;0;1;0;0', 1.8)}<path d="${starD(100, 66, 20, 5, 4)}${starD(100, 128, 14, 4, 4)}" fill="#fff"/></g>` +
      [76, 100, 124]
        .map((x, i) => `<g>${mv('translate', '0 0;0 -5;0 0', 1, i * 0.2)}<circle cx="${x}" cy="138" r="5" fill="#a9ffcf"/><path d="M${x - 8} 153q8-16 16 0z" fill="#a9ffcf"/></g>`)
        .join(''),
  },
  9: {
    d: CROWN,
    back: () =>
      [1, -1]
        .map(
          (k) =>
            `<g transform="translate(100 0) scale(${k} 1)">${[...Array(7)]
              .map((_, i) => {
                const a = ((20 + i * 21) * Math.PI) / 180;
                const x = (Math.sin(a) * 90).toFixed(1);
                const y = (104 + Math.cos(a) * 76).toFixed(1);
                return `<g transform="translate(${x} ${y}) rotate(${-20 - i * 21})"><path d="M0 0Q12 -12 30 -4Q16 10 0 0Z" fill="url(#gold)" stroke="${INK}" stroke-width="2"/></g>`;
              })
              .join('')}</g>`
        )
        .join(''),
    body: (f) => stem(158, f) + P2(CROWN, f, 4),
    art: () =>
      `<path d="M34 140H166" stroke="${INK}" stroke-width="4"/>` +
      ['#ff3d63', '#2fd6c8', '#a866ff', '#2fd6c8', '#ff3d63'].map((c, i) => CI(52 + i * 24, 150, 6, c, 2)).join('') +
      [[18, 46], [100, 18], [182, 46]].map(([x, y], i) => CI(x, y, 10, '#ff3d63', 3, an('r', '8;12;8', 1.2, i * 0.3))).join(''),
    em: () =>
      `<g opacity=".8">${spin(100, 104, 10)}<path d="${starD(100, 104, 46, 14, 12)}" fill="#fff"/></g>` +
      beat(100, 104, '1;1.15;1', 1.4, P2(starD(100, 104, 38, 17), 'url(#gold)', 4) + `<text x="100" y="117" font-family="Lalezar" font-size="30" fill="#4a2400" text-anchor="middle">1</text>`) +
      twinkle(46, 88, 11, 0) +
      twinkle(152, 120, 9, 0.6) +
      twinkle(100, 48, 10, 1.2),
  },
};

export function pixelIconSvg(r, x, y, s, f) {
  return r
    .map((v, j) =>
      [0, 1, 2, 3, 4]
        .map((i) => ((v >> (4 - i)) & 1 ? `<rect x="${x + i * s}" y="${y + j * s}" width="${s}" height="${s}" fill="${f}"/>` : ''))
        .join('')
    )
    .join('');
}

function buildPixelTrophySvg(catIdx, withLogo = false) {
  const c = CATEGORIES[catIdx];
  const [, , P, h, m, l, d, ic] = c;
  const g = new Map();
  const set = (x, y, f) => g.set(`${x},${y}`, f);
  const W = [...P].map((v) => parseInt(v, 36));
  W.forEach((w, y) => {
    for (let x = -w; x < w; x++) {
      set(x, y, y < 2 || x < -w + 2 ? l : x > w - 3 ? d : x === -w + 3 ? '#fffbe0' : m);
    }
  });
  if (h) {
    const e = Math.max(...W.slice(0, 11)) + 2;
    for (let y = 3; y < 10; y++) {
      const end = y === 3 || y === 9;
      const p = h === 2 && end ? e - 1 : e;
      const ks = end ? [...Array(Math.max(0, p - W[y]) + 1)].map((_, i) => W[y] + i) : [p];
      for (const k of ks) {
        set(k, y, m);
        set(-k - 1, y, l);
      }
    }
  }
  const o = new Set();
  g.forEach((_, k) => {
    const [x, y] = k.split(',').map(Number);
    for (let a = -1; a < 2; a++) {
      for (let b = -1; b < 2; b++) {
        const nk = `${x + a},${y + b}`;
        if (!g.has(nk)) o.add(nk);
      }
    }
  });
  const R = (k, f) => {
    const [x, y] = k.split(',');
    return `<rect x="${x}" y="${y}" width="1.04" height="1.04" fill="${f}"/>`;
  };
  return `${[...o].map((k) => R(k, '#000')).join('')}${[...g].map(([k, f]) => R(k, f)).join('')}${
    withLogo ? `<image href="/logo.webp" x="-4.25" y="1.4" width="8.5" height="8.2"/>` : ''
  }${pixelIconSvg(ic, -1.5, 16, 0.6, '#1a0b04')}`;
}

export function getFlatTrophySvgMarkup(catIdx, withLogo = false) {
  if (catIdx > 0 && TROPHY_DEFS[catIdx]) {
    const t = TROPHY_DEFS[catIdx];
    const f = `url(#m${catIdx})`;
    const inner = (t.back(f) + base(catIdx) + t.body(f) + t.art() + t.em()).replace(/<animate\w*\b[^>]*\/>/g, '');
    return `<svg viewBox="${VB}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  }
  return `<svg viewBox="-15 -3 30 26" xmlns="http://www.w3.org/2000/svg">${buildPixelTrophySvg(catIdx, withLogo)}</svg>`;
}

export const TrophyDefs = React.memo(function TrophyDefs() {
  const gradStops = (cols) =>
    cols.map((c, i) => <stop key={i} offset={i / (cols.length - 1)} stopColor={c} />);

  return (
    <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
      <defs>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          {gradStops(['#fff6b8', '#ffc21a', '#b86b00', '#ffe27a'])}
        </linearGradient>
        <linearGradient id="silver" x1="0" y1="0" x2="1" y2="1">
          {gradStops(['#fff', '#aab4c8', '#5b647c', '#e8eeff'])}
        </linearGradient>
        {CATEGORIES.map((c, i) =>
          TROPHY_DEFS[i] ? (
            <React.Fragment key={i}>
              <linearGradient id={`m${i}`} x1="0" y1="0" x2="1" y2="1">
                {gradStops([c[5], c[4], c[6], c[4], c[5]])}
              </linearGradient>
              <clipPath id={`cp${i}`}>
                <path d={TROPHY_DEFS[i].d} />
              </clipPath>
            </React.Fragment>
          ) : null
        )}
      </defs>
    </svg>
  );
});

export const FlatTrophy = React.memo(function FlatTrophy({ catIdx, className = '', withLogo = false }) {
  const html = useMemo(() => {
    if (catIdx > 0 && TROPHY_DEFS[catIdx]) {
      const t = TROPHY_DEFS[catIdx];
      const f = `url(#m${catIdx})`;
      return {
        __html: (t.back(f) + base(catIdx) + t.body(f) + t.art() + t.em()).replace(/<animate\w*\b[^>]*\/>/g, ''),
      };
    }
    return { __html: buildPixelTrophySvg(catIdx, withLogo) };
  }, [catIdx, withLogo]);

  return (
    <svg
      className={className}
      viewBox={catIdx > 0 ? VB : '-15 -3 30 26'}
      aria-hidden="true"
      dangerouslySetInnerHTML={html}
    />
  );
});

export const Trophy3D = React.memo(function Trophy3D({ catIdx }) {
  const layers = useMemo(() => {
    if (catIdx > 0 && TROPHY_DEFS[catIdx]) {
      const t = TROPHY_DEFS[catIdx];
      const c = CATEGORIES[catIdx];
      const dark = c[6];
      const f = `url(#m${catIdx})`;
      const side = (base(catIdx) + t.body(f))
        .replace(/fill="(?!none)[^"]*"/g, `fill="${dark}"`)
        .replace(/stroke="url\([^"]*\)"/g, `stroke="${dark}"`);
      const shine = `<g clip-path="url(#cp${catIdx})"><g class="shine"><path d="M0 0H30L-40 240H-70Z" fill="#fff" opacity=".5"/><path d="M42 0H52L-18 240H-28Z" fill="#fff" opacity=".4"/></g></g>`;
      return {
        isVector: true,
        back: { __html: t.back(f) },
        side: { __html: side },
        face: { __html: base(catIdx) + t.body(f) + t.art() + shine },
        em: { __html: t.em() },
      };
    }
    return {
      isVector: false,
      pixelInner: { __html: buildPixelTrophySvg(catIdx, false) },
      pixelFront: { __html: buildPixelTrophySvg(catIdx, true) },
    };
  }, [catIdx]);

  if (layers.isVector) {
    return (
      <div className="v3d">
        <svg style={{ transform: 'translateZ(-34px)' }} viewBox={VB} dangerouslySetInnerHTML={layers.back} />
        {[8, 7, 6, 5, 4, 3, 2, 1].map((k) => (
          <svg
            key={k}
            className="side"
            style={{ transform: `translateZ(${-k * 3}px)` }}
            viewBox={VB}
            dangerouslySetInnerHTML={layers.side}
          />
        ))}
        <svg
          className="face"
          style={{ transform: 'translateZ(0px)' }}
          viewBox={VB}
          dangerouslySetInnerHTML={layers.face}
        />
        <svg
          className="em"
          style={{ transform: 'translateZ(20px)' }}
          viewBox={VB}
          dangerouslySetInnerHTML={layers.em}
        />
      </div>
    );
  }

  return (
    <div className="s3d">
      {[...Array(10)].map((_, i) => (
        <svg
          key={i}
          style={{ '--i': 9 - i }}
          viewBox="-15 -3 30 26"
          dangerouslySetInnerHTML={i === 9 ? layers.pixelFront : layers.pixelInner}
        />
      ))}
    </div>
  );
});

export const CategoryStageTrophy = React.memo(function CategoryStageTrophy({ catIdx }) {
  return (
    <>
      <div className="rays" />
      <div className="halo" />
      <div className="wave" />
      <div className="wave w2" />
      <div className="drop">
        <Trophy3D catIdx={catIdx} />
      </div>
      <div className="orbit">
        {[...Array(14)].map((_, i) => (
          <i
            key={i}
            style={{
              '--a': `${(i * 360) / 9}deg`,
              '--r': `${44 + (i % 3) * 7}%`,
              '--t': `${3 + (i % 4)}s`,
              '--d': `${-i * 0.37}s`,
            }}
          />
        ))}
      </div>
    </>
  );
});

export const CategoryWatermark = React.memo(function CategoryWatermark({ catIdx }) {
  const html = useMemo(() => {
    if (TROPHY_DEFS[catIdx]) {
      return { __html: TROPHY_DEFS[catIdx].em().replace(/<animate\w*\b[^>]*\/>/g, '') };
    }
    const c = CATEGORIES[catIdx];
    return { __html: pixelIconSvg(c[7], 0, 0, 1, c[4]) };
  }, [catIdx]);

  return (
    <svg
      className="wm"
      viewBox={TROPHY_DEFS[catIdx] ? VB : '0 0 5 5'}
      aria-hidden="true"
      dangerouslySetInnerHTML={html}
    />
  );
});
