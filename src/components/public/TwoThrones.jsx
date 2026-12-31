import React, { useMemo } from 'react';
import { THRONE_LEADERS } from '../../lib/thronesData';

function escapeXml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export function buildThroneSvgMarkup(p, o) {
  const flip = (s) => s + `<g transform="matrix(-1 0 0 1 600 0)">${s}</g>`;
  const P = (d, f, s = '#3b1600', w = 3) =>
    `<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round"/>`;
  const C = (x, y, r, f, s = '#3b1600', w = 2) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
  const gem = (x, y, r) =>
    P(`M${x} ${y - r}L${x + r * 0.75} ${y}L${x} ${y + r}L${x - r * 0.75} ${y}Z`, `url(#${p}j)`, '#fff0c2', 2);

  const G = `url(#${p}g)`;
  const O = `url(#${p}o)`;
  const D = `url(#${p}d)`;
  const S = `url(#${p}s)`;
  const M = `url(#${p}m)`;
  const L = '#2a0f00';

  const grad = (id, c, x = 0, y = 1) =>
    `<linearGradient id="${p + id}" x1="0" y1="0" x2="${x}" y2="${y}">${c
      .map((v, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${v}"/>`)
      .join('')}</linearGradient>`;

  const hand = (y) =>
    P(`M242 ${y - 6}Q258 ${y + 3} 274 ${y + 3}L275 ${y + 34}Q258 ${y + 34} 242 ${y + 43}Q251 ${y + 19} 242 ${y - 6}Z`, G, L, 2.5) +
    `<path d="M249 ${y + 2}Q255 ${y + 19} 249 ${y + 35}M267 ${y + 5}V${y + 32}" fill="none" stroke="${L}" stroke-width="2"/>` +
    gem(258, y + 19, 7) +
    P(`M271 ${y + 2}Q285 ${y - 7} 299 ${y - 1}L300 ${y + 36}Q285 ${y + 41} 271 ${y + 34}Z`, D, L, 2) +
    P(`M274 ${y + 6}Q284 ${y} 293 ${y + 3}L294 ${y + 32}Q284 ${y + 36} 274 ${y + 30}Z`, M, L, 1.5) +
    [0, 1, 2, 3]
      .map((n) => {
        const a = y + n * 9;
        const e = n === 3 ? 318 : n === 0 ? 322 : 325;
        return (
          P(
            `M287 ${a}H${e - 7}Q${e + 2} ${a} ${e} ${a + 4.6}Q${e - 1} ${a + 8.6} ${e - 9} ${a + 8.6}H287Q283 ${a + 4.3} 287 ${a}Z`,
            M,
            L,
            1.6
          ) +
          `<path d="M302 ${a + 0.5}q3 4 0 8M${e - 10} ${a + 0.5}q3 4 0 8" fill="none" stroke="${L}" stroke-width="1.3"/>` +
          `<path d="M290 ${a + 2.2}H${e - 8}" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round"/>` +
          P(`M284 ${a + 4.3}L291 ${a + 0.6}L298 ${a + 4.3}L291 ${a + 8}Z`, O, '#fff0c2', 1)
        );
      })
      .join('') +
    P(
      `M272 ${y + 9}Q279 ${y - 9} 297 ${y - 7}Q312 ${y - 4} 309 ${y + 3}Q307 ${y + 8} 299 ${y + 4}Q289 ${y + 1} 283 ${y + 18}Q274 ${y + 19} 272 ${y + 9}Z`,
      M,
      L,
      1.8
    ) +
    `<path d="M283 ${y - 1}q6 1 7 7M297 ${y - 6}q3 4 0 9" fill="none" stroke="${L}" stroke-width="1.3"/>`;

  let rays = '';
  for (let i = 0; i < 24; i++) {
    rays += `<path d="M300 270L284 -40H316Z" fill="#ffb347" opacity=".045" transform="rotate(${i * 15} 300 270)"/>`;
  }

  let wings = '';
  for (let i = 0; i < 7; i++) {
    const y = 215 + i * 47;
    const x = 8 + i * 13;
    const t = y - 145 + i * 9;
    wings +=
      P(
        `M175 ${y}C115 ${y - 5} ${x + 40} ${t + 75} ${x} ${t}C${x + 4} ${t + 115} ${x + 70} ${y + 70} 175 ${y + 62}Z`,
        i % 2 ? O : G
      ) +
      `<path d="M170 ${y + 28}Q${x + 55} ${y + 5} ${x + 9} ${t + 28}" fill="none" stroke="#fff0c2" stroke-opacity=".55" stroke-width="2"/>`;
  }

  let dust = '';
  for (let i = 0; i < 14; i++) {
    dust += `<circle class="ember" style="animation-delay:-${(i * 0.37).toFixed(2)}s" cx="${40 + ((i * 137) % 520)}" cy="${200 + ((i * 97) % 440)}" r="${2 + (i % 3)}" fill="#ffc24a"/>`;
  }

  let erm = '';
  [
    [240, 303],
    [262, 292],
    [280, 313],
    [320, 313],
    [338, 292],
    [360, 303],
  ].forEach(([x, y]) => {
    erm += `<path d="M${x} ${y}l4 11-4-3-4 3Z" fill="#1a0f0a"/>`;
  });

  const k = Math.max(124 / o.iw, 144 / o.ih) * o.z;
  const imgW = (o.iw * k).toFixed(2);
  const imgH = (o.ih * k).toFixed(2);
  const imgX = (300 - (o.iw * k) / 2 + o.x).toFixed(2);
  const imgY = (222 - (o.ih * k) / 2 + o.y).toFixed(2);

  return `
    <defs>
      ${grad('m', ['#fff8dc', '#ffd257', '#e8870f', '#8a3d00'])}
      <filter id="${p}f" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000" flood-opacity=".8"/>
      </filter>
      ${grad('g', ['#fff3c4', '#ffc24a', '#a85a08', '#ffd67a', '#8a4604'], 1)}
      ${grad('o', ['#ff9a2e', '#ff6a00', '#b83c00', '#5c1a00'])}
      ${grad('d', ['#4a342a', '#1d100a', '#0a0503'], 1)}
      ${grad('s', ['#fff', '#c9ced8', '#6e7480', '#e8ebf0'], 1, 0)}
      ${grad('j', ['#ffe08a', '#ff6a00', '#8a2600'], 1)}
      <radialGradient id="${p}h">
        <stop offset="0" stop-color="#ffb347" stop-opacity=".42"/>
        <stop offset=".55" stop-color="#ff6a00" stop-opacity=".12"/>
        <stop offset="1" stop-color="#ff6a00" stop-opacity="0"/>
      </radialGradient>
      <pattern id="${p}q" width="30" height="38" patternUnits="userSpaceOnUse">
        <path d="M15 0L30 19L15 38L0 19Z" fill="none" stroke="#ffb347" stroke-opacity=".22" stroke-width="1.5"/>
        <circle cx="15" cy="19" r="2" fill="#ffc24a" opacity=".5"/>
      </pattern>
      <clipPath id="${p}c"><ellipse cx="300" cy="222" rx="62" ry="72"/></clipPath>
    </defs>
    <circle cx="300" cy="270" r="300" fill="url(#${p}h)"/>
    ${rays}
    ${flip(wings)}
    ${P('M145 620V240C145 150 232 128 300 20C368 128 455 150 455 240V620Z', G, '#3b1600', 5)}
    ${P('M170 610V246C170 172 245 145 300 58C355 145 430 172 430 246V610Z', '#6e2200')}
    ${P('M170 610V246C170 172 245 145 300 58C355 145 430 172 430 246V610Z', `url(#${p}q)`, G, 4)}
    ${C(300, 30, 17, G)}${gem(300, 30, 12)}
    ${flip(P('M122 632V215Q124 185 142 168Q160 185 162 215V632Q160 652 142 656Q124 652 122 632Z', G) + C(142, 162, 17, G) + gem(142, 240, 15) + P('M132 275H152V420H132Z', O, '#ffd67a', 2))}
    <rect x="130" y="558" width="340" height="115" rx="56" fill="${G}" stroke="#3b1600" stroke-width="3"/>
    <rect x="150" y="576" width="300" height="80" rx="40" fill="${D}"/>
    <ellipse cx="300" cy="708" rx="275" ry="34" fill="#000" opacity=".45"/>
    <ellipse cx="300" cy="694" rx="260" ry="38" fill="${D}" stroke="${G}" stroke-width="6"/>
    <ellipse cx="300" cy="681" rx="236" ry="33" fill="${O}" stroke="${G}" stroke-width="4"/>
    <ellipse cx="300" cy="667" rx="214" ry="28" fill="${G}" stroke="#3b1600" stroke-width="3"/>
    <ellipse cx="300" cy="667" rx="188" ry="20" fill="#6e2200" stroke="#fff0c2" stroke-opacity=".5" stroke-width="1.5"/>
    ${P('M232 292C165 315 155 490 92 672Q150 650 198 684Q248 655 300 684Q352 655 402 684Q450 650 508 672C445 490 435 315 368 292Z', O, G, 6)}
    ${flip(P('M262 292C214 262 204 210 214 160C232 196 250 205 266 214Z', O, G, 5))}
    ${flip('<path d="M225 345Q195 500 150 650M245 420Q232 540 205 662" fill="none" stroke="#5c1a00" stroke-width="7" stroke-linecap="round" opacity=".6"/>')}
    ${flip(P('M232 530L224 645H280L292 530Z', D, G, 3) + P('M222 632H280L288 682H208Q206 650 222 632Z', D, G, 4) + P('M258 508L284 535L258 570L232 535Z', G) + gem(258, 537, 11))}
    ${P('M244 298Q300 280 356 298L374 390L346 470L366 555Q300 580 234 555L254 470L226 390Z', D, G, 3)}
    ${P('M272 470H328L342 600L300 645L258 600Z', O, G, 5)}
    ${P('M250 318Q300 350 350 318L340 420Q300 458 260 420Z', D, G, 5)}
    ${P('M308 340L278 382H297L288 414L324 368H304Z', O, '#fff0c2', 2)}
    ${P('M250 455H350V481H250Z', G)}${gem(300, 468, 17)}
    ${flip(P('M238 320C200 345 186 425 218 455L280 462L288 428L246 418L268 345Z', D, G, 3) + P('M240 415L282 426L276 462L232 450Z', G))}
    ${P('M287 498H313V650L300 682L287 650Z', S, '#3a3f4a', 2)}<path d="M300 508V662" stroke="#6e7480" stroke-width="3"/>
    <g transform="translate(0 30)">${P('M234 438Q266 462 300 450Q334 462 366 438L362 466Q332 484 300 472Q268 484 238 466Z', G)}${C(236, 452, 9, G)}${C(364, 452, 9, G)}</g>
    ${P('M291 382H309V486H291Z', '#4a1600')}<path d="M292 392l16 8M292 404l16 8M292 466l16 8" stroke="#ff8a1e" stroke-width="3"/>${C(300, 376, 16, G, '#3b1600', 3)}${gem(300, 376, 11)}
    <g filter="url(#${p}f)"><g transform="translate(300 442) scale(1.15) translate(-300 -442)">${hand(408)}<g transform="matrix(-1 0 0 1 600 0)">${hand(442)}</g></g></g>
    ${flip(P('M262 290C214 270 168 298 156 372C185 345 215 345 250 357Z', G, '#3b1600', 4) + P('M250 296C218 290 188 305 176 335C200 322 222 323 246 330Z', O) + P('M168 340L130 318L172 312Z', G) + gem(214, 310, 12))}
    ${P('M208 322C225 266 268 258 300 290C332 258 375 266 392 322C358 304 335 318 300 350C265 318 242 304 208 322Z', '#fff8ea', '#d9b98a', 3)}${erm}
    <ellipse cx="300" cy="222" rx="66" ry="76" fill="#1a0a03" stroke="${G}" stroke-width="12"/>
    <g clip-path="url(#${p}c)">
      <image href="${escapeXml(o.throneSrc)}" x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="none"/>
    </g>
    <ellipse cx="300" cy="222" rx="65" ry="75" fill="none" stroke="#fff0c2" stroke-width="2"/>
    <ellipse cx="300" cy="222" rx="73" ry="83" fill="none" stroke="#ff6a00" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>
    ${P('M240 160L222 82L262 117L276 62L300 104L324 62L338 117L378 82L360 160Q300 140 240 160Z', G, '#3b1600', 4)}
    ${P('M237 144Q300 122 363 144V166Q300 144 237 166Z', G)}
    ${C(222, 80, 8, G)}${C(276, 60, 9, G)}${C(324, 60, 9, G)}${C(378, 80, 8, G)}
    ${gem(300, 139, 19)}${gem(264, 146, 10)}${gem(336, 146, 10)}
    <text class="nm" x="300" y="774" text-anchor="middle" font-family="Lalezar, Cairo, sans-serif" font-size="46" fill="${G}" stroke="#1c0a02" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${escapeXml(o.name)}</text>
    <path d="M165 784Q300 812 435 784Q300 800 165 784Z" fill="${G}"/>
    ${gem(300, 796, 9)}
    ${dust}
  `;
}

export function TwoThrones({ pickedModName, onOpenProfile }) {
  const rendered = useMemo(
    () =>
      THRONE_LEADERS.map((item) => ({
        ...item,
        markup: buildThroneSvgMarkup(item.id, item),
      })),
    []
  );

  return (
    <section className="thrones-stage" aria-label="العرشان — قادة ما وراء الكواليس">
      <div className="thrones-head">
        <span className="thrones-line" />
        <span className="thrones-badge">👑 قادة ما وراء الكواليس · العرشان</span>
        <span className="thrones-line" />
      </div>

      <div className="thrones-grid">
        {rendered.map((item, idx) => {
          const isPicked = pickedModName === item.name;
          return (
            <button
              key={item.id}
              type="button"
              className={`thrones-card ${isPicked ? 'is-picked' : ''}`}
              style={{ '--td': `${idx * 0.14}s` }}
              aria-label={`فتح صفحة ${item.name} الخاصة`}
              onClick={() => onOpenProfile?.(item.slug)}
            >
              <svg
                viewBox="0 0 600 810"
                role="img"
                aria-hidden="true"
                dangerouslySetInnerHTML={{ __html: item.markup }}
              />
              <span className={`thrones-cta ${isPicked ? 'is-picked' : ''}`}>
                {isPicked ? '✓ اختيارك · عرض الصفحة' : '👑 عرض الصفحة والتصويت'}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
