import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BRAND_ICONS, CATEGORIES, isValidPicUrl, safeHex } from '../../lib/constants';
import { THRONE_LEADERS } from '../../lib/thronesData';
import { FlatTrophy, TrophyDefs } from '../Trophy3D';
import { buildThroneSvgMarkup } from './TwoThrones';
import '../../styles/show.css';

const INITIAL_STREAMERS = [
  {
    slug: 'xlxwi',
    name: 'xlxwi',
    logo: 'https://files.kick.com/images/user/6108547/profile_image/conversion/362efcef-9e23-4f67-8701-90dbad636509-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/6015719/banner_image/775cfd59-5751-491e-a9a1-751d7de1fad1',
    fans: 289161,
    h: 28,
  },
  {
    slug: 'oflag',
    name: 'oFLaG',
    logo: 'https://files.kick.com/images/user/32226095/profile_image/conversion/c0ab5024-28a3-4e5f-a3b4-8ae315d1dc0a-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/31174372/banner_image/0bff7724-3ee7-4fc8-a4e1-8277dec479ee',
    fans: 122207,
    h: 350,
  },
  {
    slug: 'fahad',
    name: 'Fahad',
    logo: 'https://files.kick.com/images/user/6332557/profile_image/conversion/dcd94f18-9fc6-47d4-83a4-a65efc206914-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/6239409/banner_image/eaf69c64-b0c8-450a-a0ef-c0a39cd04cb0',
    fans: 216183,
    h: 205,
  },
  {
    slug: 'rpwy',
    name: 'RpWy',
    logo: 'https://files.kick.com/images/user/6082795/profile_image/conversion/087bb847-d46a-4c2c-85cb-4cedd4ea4901-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/5990005/banner_image/3b9c2a84-8b63-4416-8012-ce27632c2e1f',
    fans: 163305,
    h: 275,
  },
  {
    slug: 'iabs',
    name: 'iABS',
    logo: 'https://files.kick.com/images/user/1106194/profile_image/conversion/140c7236-24f9-4267-b318-6be659f6035e-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/1067089/banner_image/bf410687-64a8-4654-9317-053bf787e392',
    fans: 194476,
    h: 160,
  },
  {
    slug: 'xtroet',
    name: 'XTROET',
    logo: 'https://files.kick.com/images/user/6095331/profile_image/conversion/6e1721f0-1d51-4dc3-8dc6-dee0bcfc59ea-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/6002519/banner_image/6e5ef95b-ea8f-4612-ae84-3dac1d6e439f',
    fans: 109887,
    h: 45,
  },
  {
    slug: 'ab2dy',
    name: 'Ab2dy',
    logo: 'https://files.kick.com/images/user/6454354/profile_image/conversion/8abc02e5-0b38-48cc-8e11-25daec701066-fullsize.webp',
    banner: 'https://files.kick.com/images/channel/6361067/banner_image/74087c27-e8ba-42da-a7d2-a8a2219ef906',
    fans: 150517,
    h: 320,
  },
];

function formatFollowersK(count) {
  const n = Number(count) || 0;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

const MAKERS = [
  ['REEM', 'صاحبة الفكرة', 'ixravii', 'Reem_qx', '/makers/reem-av.png', '/makers/reem-bg.png', '#ff6fae'],
  ['HSG', 'برمجة الموقع بالكامل وإدارته', 'Moh_hsg', 'HSG2', '/makers/hsg-av.png', '/makers/hsg-bg.png', '#1fe0a0'],
];

const PL = [
  ['#ffd23f', '#b87400', 'الأول'],
  ['#dfe6f5', '#7d889f', 'الثاني'],
  ['#ff9f5a', '#8f3f12', 'الثالث'],
];

const MOTIF = [
  'M7 4h10v5a5 5 0 01-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 14v4M8 20h8',
  'M12 21a8 8 0 100-16 8 8 0 000 16M12 9v4l3 2M10 2h4',
  'M12 20C4 14 2 10 4 7s6-3 8 1c2-4 6-4 8-1s0 7-8 13z',
  'M12 21a9 9 0 100-18 9 9 0 000 18M7 13q5 7 10 0zM8 9l2 1M16 9l-2 1',
  'M3 5h18v12H10l-5 4v-4H3zM8 11h.1M12 11h.1M16 11h.1',
  'M12 9a3 3 0 100 6 3 3 0 000-6M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10',
  'M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4',
  'M4 8h5a3 3 0 116 0h5v5a3 3 0 100 6v2H4z',
  'M3 8l4 4 5-8 5 8 4-4-2 11H5z',
];

const INK = '#140905';
const G = 'url(#gold)';
const S = 'url(#silver)';
const W_STROKE = 'stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"';

const starD = (x, y, R, r, n = 5) =>
  'M' +
  [...Array(n * 2)]
    .map((_, i) => {
      const a = (i * Math.PI) / n - Math.PI / 2;
      const q = i % 2 ? r : R;
      return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`;
    })
    .join('L') +
  'Z';

const gearD = (x, y, r, n) =>
  'M' +
  [...Array(n * 4)]
    .map((_, i) => {
      const a = ((i - 0.5) * Math.PI) / (n * 2);
      const q = i % 4 < 2 ? r : r * 0.8;
      return `${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`;
    })
    .join('L') +
  'Z';

const P2 = (d, f, w = 3, x = '') =>
  `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" ${x}/>`;
const CI = (x, y, r, f, w = 3) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${INK}" stroke-width="${w}"/>`;

const heart = (f) =>
  P2('M50 88C4 56 6 14 30 12C42 11 48 20 50 27C52 20 58 11 70 12C94 14 96 56 50 88Z', f, 4) +
  '<path d="M22 34q2-12 13-13" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>';
const star = (f) => P2(starD(50, 52, 46, 20), f, 4);
const bubble = (f) =>
  P2('M10 14H90Q96 14 96 22V64Q96 72 88 72H44L20 92L26 72H12Q4 72 4 64V22Q4 14 10 14Z', f, 4) +
  [28, 50, 72].map((x) => CI(x, 43, 7, '#fff', 2)).join('');
const face = (f) =>
  CI(50, 50, 44, f, 4) +
  `<path d="M22 40q10-14 20 0M58 40q10-14 20 0" stroke="${INK}" stroke-width="6" fill="none" stroke-linecap="round"/>` +
  P2('M22 56H78Q74 86 50 86Q26 86 22 56Z', '#4a0d16', 4) +
  P2('M28 58H72L68 66H32Z', '#fff', 2);
const clock = (f) =>
  P2('M40 2H60V14H40Z', S) +
  CI(50, 56, 40, f, 4) +
  CI(50, 56, 29, '#fff', 3) +
  `<path d="M50 56V33" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M50 56H67" stroke="#d61f3c" stroke-width="5" stroke-linecap="round"/>`;
const signal = (f) =>
  [[14, 66, 22], [40, 46, 42], [66, 22, 66]].map(([x, y, h]) => P2(`M${x} ${y}h20v${h}h-20z`, f, 4)).join('') +
  CI(76, 10, 8, '#3dff8a', 3);
const cog = (f) => P2(gearD(50, 50, 44, 10), f, 4) + CI(50, 50, 15, '#1c1520', 4);
const headset = (f) =>
  `<path d="M16 62V48a34 34 0 0168 0V62" fill="none" stroke="${INK}" stroke-width="15"/><path d="M16 62V48a34 34 0 0168 0V62" fill="none" stroke="${S}" stroke-width="8"/>` +
  P2('M8 52H28V86H8Z', f, 4) +
  P2('M72 52H92V86H72Z', f, 4) +
  `<path d="M82 86q0 10-28 8" fill="none" stroke="${INK}" stroke-width="5"/>` +
  CI(50, 93, 6, f, 3);
const bulb = () =>
  P2('M50 6a32 32 0 0118 58q-5 6-5 12H37q0-6-5-12A32 32 0 0150 6Z', G, 4) +
  P2('M37 78H63V94H37Z', S, 3) +
  '<path d="M40 40l10 14 10-14M50 54v20" stroke="#fff" stroke-width="4" fill="none"/>';
const planet = (f) =>
  CI(50, 50, 28, f, 4) +
  `<ellipse cx="50" cy="50" rx="48" ry="14" fill="none" stroke="${G}" stroke-width="6" transform="rotate(-20 50 50)"/>`;
const gift = (f) =>
  P2('M14 42H86V92H14Z', f, 4) +
  P2('M8 28H92V46H8Z', f, 4) +
  P2('M42 28H58V92H42Z', G, 3) +
  P2('M50 28Q18 24 28 8Q44 4 50 28Q56 4 72 8Q82 24 50 28Z', G, 3);
const horn = (f) =>
  P2('M16 40L78 12V80L16 58Z', f, 4) +
  P2('M8 40H18V58H8Z', S, 3) +
  P2('M28 62L40 66L44 90H32Z', S, 3) +
  '<path d="M86 30q10 16 0 32" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>';
const puzzle = (f) => P2('M12 26H38C32 4 68 4 62 26H88V50C66 44 66 80 88 74V92H12Z', f, 4);
const shield = (f) =>
  P2('M50 6L90 20V50Q88 80 50 95Q12 80 10 50V20Z', f, 4) +
  '<path d="M30 50l14 15 27-30" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
const crownP = (f) =>
  P2('M10 80L4 24L30 46L50 10L70 46L96 24L90 80Z', G, 4) +
  P2('M10 80H90V94H10Z', f, 3) +
  [[4, 22], [50, 9], [96, 22]].map(([x, y]) => CI(x, y, 6, '#ff3d63', 2)).join('');
const gem = (f) =>
  P2('M24 14H76L96 38L50 92L4 38Z', f, 4) +
  '<path d="M4 38H96M24 14L36 38L50 92L64 38L76 14M36 38L50 14L64 38" stroke="#fff" stroke-width="2.5" fill="none"/>';
const calendar = (f) =>
  P2('M10 18H90V92H10Z', '#fff', 4) +
  P2('M10 18H90V40H10Z', f, 4) +
  P2('M26 8H36V30H26ZM64 8H74V30H64Z', S, 3) +
  P2(starD(50, 66, 20, 9), f, 3);
const bell = (f) =>
  CI(50, 84, 10, G, 4) +
  P2('M50 10C30 10 24 28 24 46C24 64 10 70 10 78H90C90 70 76 64 76 46C76 28 70 10 50 10Z', f, 4) +
  `<path d="M36 40q2-14 12-17" ${W_STROKE}/>`;
const bolt = (f) => P2('M56 4L18 56H44L36 96L84 40H56L70 4Z', f, 4);
const fire = (f) =>
  P2('M52 4C60 28 86 36 84 62C82 84 68 96 50 96C28 96 16 80 18 60C20 46 28 40 32 30C36 40 40 44 44 44C54 34 54 20 52 4Z', f, 4) +
  P2('M50 56C66 68 68 90 50 90C32 90 34 70 50 56Z', '#ffd23f', 3);
const eye = (f) =>
  P2('M4 50Q50 2 96 50Q50 98 4 50Z', '#fff', 4) +
  CI(50, 50, 21, f, 4) +
  CI(50, 50, 9, INK, 0) +
  CI(57, 43, 5, '#fff', 0);
const rocket = (f) =>
  P2('M32 56L14 80L34 76ZM68 56L86 80L66 76Z', f, 4) +
  P2('M40 76L50 96L60 76Z', '#ff9a1f', 3) +
  P2('M50 4C70 20 72 50 66 78H34C28 50 30 20 50 4Z', '#fff', 4) +
  CI(50, 40, 11, f, 4);
const brush = (f) =>
  P2('M84 6L94 16L52 66L36 50Z', G, 4) +
  P2('M36 50L52 66C50 88 28 96 6 90C22 82 14 58 36 50Z', f, 4);
const mic = (f) =>
  `<path d="M22 46a28 28 0 0056 0M50 74V90M32 92H68" stroke="${S}" stroke-width="7" fill="none" stroke-linecap="round"/>` +
  P2('M34 22a16 16 0 0132 0V46a16 16 0 01-32 0Z', f, 4) +
  `<path d="M38 28H62M38 40H62" ${W_STROKE}/>`;
const medalP = (f) =>
  P2('M26 4H46L58 40H40ZM74 4H54L42 40H60Z', f, 4) +
  CI(50, 64, 30, G, 4) +
  P2(starD(50, 64, 19, 8), '#fff', 2);

const PR = [
  [crownP, star, shield, gem],
  [clock, signal, calendar, bell],
  [heart, gift, medalP, star],
  [face, bubble, fire, bolt],
  [bubble, bell, bolt, heart],
  [headset, cog, eye, shield],
  [bulb, planet, rocket, brush],
  [gift, horn, calendar, mic],
  [puzzle, cog, rocket, medalP],
  [crownP, gem, medalP, fire],
];
const POS = [[0, 9], [78, 9], [0, 63], [78, 63]];

function hexToHueSat(hex) {
  const n = parseInt(String(hex || '#ffb81f').replace('#', ''), 16);
  const v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const M = Math.max(...v);
  const d = M - Math.min(...v) || 1;
  const [r, g, b] = v;
  const hue = Math.round(60 * (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4));
  const sat = M && d / M < 0.3 ? 18 : 75;
  return [hue, sat];
}

function getShareHref(mod, k, catIdx, isTie = false) {
  const h = String(mod.x_handle || '')
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\/?/, '')
    .replace(/^@/, '');
  const tag = /^\w{1,15}$/.test(h) ? `@${h}` : `#${String(mod.name || '').replace(/\s+/g, '_')}`;
  const place = isTie && k === 0 ? 'الأول (بالتعادل)' : ['الأول', 'الثاني', 'الثالث'][k];
  const text = `مبروك ${tag} المركز ${place} في «${CATEGORIES[catIdx]?.[0] || ''}» بحفل توزيع جوائز صنّاع الترفيه Level One`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

function detectInitialPerfTier() {
  if (typeof window === 'undefined') return 'high';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'light';
  const cores = Number(navigator.hardwareConcurrency || 0);
  const mem = Number(navigator.deviceMemory || 0);
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if ((cores > 0 && cores <= 4) || (mem > 0 && mem <= 4) || coarse) {
    return 'balanced';
  }
  return 'high';
}

function AnimatedNumber({ value, duration = 900 }) {
  const target = Number(value) || 0;
  const spanRef = useRef(null);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    if (
      target === 0 ||
      (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    ) {
      el.textContent = String(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    el.textContent = '0';
    const tick = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / duration));
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(target * eased));
      if (k < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        el.textContent = String(target);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return <span ref={spanRef}>{target}</span>;
}

function LaurelSvg() {
  const leaves = useMemo(() => {
    const items = [];
    for (let k = 0; k < 11; k++) {
      const a = Math.PI / 2 + 0.35 + k * 0.22;
      const x = 100 + 88 * Math.cos(a);
      const y = 100 + 88 * Math.sin(a);
      const r = (a * 180) / Math.PI + 90;
      [-1, 1].forEach((o) => {
        items.push({
          key: `${k}_${o}`,
          d: `${0.4 + k * 0.1}s`,
          cx: x,
          cy: y + o * 2,
          transform: `rotate(${r + o * 30} ${x} ${y})`,
        });
      });
    }
    return items;
  }, []);

  return (
    <svg className="ln" viewBox="0 0 200 200">
      <g>
        {leaves.map((l) => (
          <ellipse key={l.key} style={{ '--d': l.d }} cx={l.cx} cy={l.cy} rx="11" ry="4.2" transform={l.transform} />
        ))}
      </g>
      <g transform="matrix(-1 0 0 1 200 0)">
        {leaves.map((l) => (
          <ellipse key={l.key} style={{ '--d': l.d }} cx={l.cx} cy={l.cy} rx="11" ry="4.2" transform={l.transform} />
        ))}
      </g>
    </svg>
  );
}

function CrownSvg() {
  return (
    <svg className="ln crown" viewBox="0 0 100 62">
      <path pathLength="1" style={{ fill: '#ffc52e', '--d': '1.2s' }} d="M8 55L3 12l25 20L50 3l22 29 25-20-5 43z" />
    </svg>
  );
}

function MedalSvg({ k }) {
  return (
    <svg className="md" viewBox="0 0 60 78">
      <path d="M10 0h14l12 30H22zM50 0H36L24 30h14z" fill="#c4142c" />
      <circle cx="30" cy="52" r="24" fill={PL[k][0]} stroke={PL[k][1]} strokeWidth="4" />
      <circle cx="30" cy="52" r="16" fill="none" stroke="#fff9" strokeWidth="2" strokeDasharray="3 4" />
      <text x="30" y="62" textAnchor="middle" fontSize="28" fontFamily="Lalezar,Cairo" fill="#3a1c00">
        {k + 1}
      </text>
    </svg>
  );
}

function ShowAvatar({ mod }) {
  const [failed, setFailed] = useState(false);
  const pic = !failed && mod?.img_url && isValidPicUrl(mod.img_url) ? mod.img_url : '';

  useEffect(() => {
    setFailed(false);
  }, [mod?.img_url]);

  return pic ? (
    <img
      className="av"
      src={pic}
      alt={mod.name || ''}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="av">{[...(mod?.name || '؟')][0]}</span>
  );
}

function ShowBanner({ mod }) {
  const [failed, setFailed] = useState(false);
  const ban = !failed && mod?.banner_url && isValidPicUrl(mod.banner_url) ? mod.banner_url : '';

  useEffect(() => {
    setFailed(false);
  }, [mod?.banner_url]);

  return (
    <div className="bn">
      {ban ? (
        <img
          src={ban}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : null}
    </div>
  );
}

function MotifsBg({ catIdx }) {
  return (
    <>
      {Array.from({ length: 14 }, (_, k) => (
        <svg
          key={k}
          className="mo"
          viewBox="0 0 24 24"
          style={{
            left: `${(k * 37 + 5) % 94}%`,
            top: `${(k * 53 + 3) % 90}%`,
            width: `${4 + (k % 4) * 2}vmin`,
            '--d': `-${k * 1.3}s`,
          }}
        >
          <path d={MOTIF[catIdx]} />
        </svg>
      ))}
    </>
  );
}

function CurtainStage() {
  return (
    <div className="stg">
      <div className="drp l">
        <i />
        <b />
      </div>
      <div className="drp r">
        <i />
        <b />
      </div>
      <svg className="val" viewBox="0 0 1000 120" preserveAspectRatio="none">
        <defs>
          <linearGradient id="vg" x2="0" y2="1">
            <stop stopColor="#2a0005" />
            <stop offset=".55" stopColor="#a5101f" />
            <stop offset="1" stopColor="#4a0209" />
          </linearGradient>
        </defs>
        <path
          className="f"
          d="M0 0H1000V58Q900 132 800 58Q700 132 600 58Q500 132 400 58Q300 132 200 58Q100 132 0 58Z"
        />
        <path
          className="fr"
          d="M0 58Q100 132 200 58Q300 132 400 58Q500 132 600 58Q700 132 800 58Q900 132 1000 58"
        />
        <path
          className="tr"
          d="M0 58Q100 132 200 58Q300 132 400 58Q500 132 600 58Q700 132 800 58Q900 132 1000 58"
        />
        <path
          className="fold"
          d={[0, 200, 400, 600, 800]
            .map((x) => `M${x} 22Q${x + 100} 92 ${x + 200} 22M${x} 40Q${x + 100} 112 ${x + 200} 40`)
            .join('')}
        />
      </svg>
      <div className="seal">
        <img src="/logo.webp" alt="Level One" />
      </div>
    </div>
  );
}

function CeremonyScene({ catIdx }) {
  const bits = useMemo(() => {
    return [...Array(16)].map((_, k) => {
      const a = k * 0.393;
      const html =
        k % 2
          ? P2(starD(50, 50, 48, 18, 4), '#fff', 0)
          : PR[catIdx][k % 4 === 0 ? 0 : 1]('var(--m)');
      return {
        key: k,
        style: {
          left: '47%',
          top: '45%',
          '--z': `${4 + (k % 3) * 1.6}%`,
          '--x': `${Math.round(Math.cos(a) * 700)}%`,
          '--y': `${Math.round(Math.sin(a) * 650)}%`,
          '--d': `${(1.5 + (k % 5) * 0.4).toFixed(1)}s`,
        },
        html,
      };
    });
  }, [catIdx]);

  const props = useMemo(
    () =>
      PR[catIdx].map((fn, k) => ({
        key: k,
        style: {
          left: `${POS[k][0]}%`,
          top: `${POS[k][1]}%`,
          '--d': `${1.6 + k * 0.15}s`,
        },
        html: fn('var(--m)'),
      })),
    [catIdx]
  );

  return (
    <div className="cer">
      <i className="ry" />
      <svg className="sun" viewBox="0 0 400 400">
        <g className="r" style={{ animationDirection: 'reverse' }}>
          <circle
            cx="200"
            cy="200"
            r="168"
            fill="none"
            stroke="var(--m)"
            strokeWidth="3"
            strokeDasharray="2 14"
            strokeLinecap="round"
          />
          {[...Array(8)].map((_, k) => (
            <path
              key={k}
              d={starD(200, 32, 11, 4, 4)}
              fill="#fff"
              transform={`rotate(${k * 45} 200 200)`}
            />
          ))}
        </g>
        <circle cx="200" cy="200" r="148" fill="none" stroke="var(--m)" strokeWidth="2" opacity=".5" />
      </svg>
      <i className="light" />
      <i className="floor" />
      <i className="wv" />
      {bits.map((b) => (
        <svg
          key={b.key}
          className="bit"
          style={b.style}
          viewBox="0 0 100 100"
          dangerouslySetInnerHTML={{ __html: b.html }}
        />
      ))}
      <div className="cupbox">
        <FlatTrophy catIdx={catIdx} withLogo={catIdx === 0} />
      </div>
      {props.map((p) => (
        <svg
          key={p.key}
          className="prop"
          style={p.style}
          viewBox="0 0 100 100"
          dangerouslySetInnerHTML={{ __html: p.html }}
        />
      ))}
    </div>
  );
}

export const WinnersShowModal = React.memo(function WinnersShowModal({
  mods,
  winners,
  showData = null,
  onClose,
}) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const timerRef = useRef(null);
  const partyRef = useRef(null);
  const slidesRef = useRef([]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [slideIdx, setSlideIdx] = useState(0);
  const [flashKey, setFlashKey] = useState(0);
  const [wipeKey, setWipeKey] = useState(0);
  const [streamers, setStreamers] = useState(INITIAL_STREAMERS);
  const [perfTier, setPerfTier] = useState(detectInitialPerfTier);
  const [audioStatus, setAudioStatus] = useState('loading'); // 'loading' | 'playing' | 'blocked' | 'muted'
  const audioRef = useRef(null);
  const perfTierRef = useRef(perfTier);
  perfTierRef.current = perfTier;
  const needsOwnDefs = useMemo(
    () => typeof document === 'undefined' || !document.getElementById('gold'),
    []
  );

  // Fetch live Kick banners, avatars, usernames, and follower counts
  useEffect(() => {
    let active = true;
    Promise.all(
      INITIAL_STREAMERS.map(async (s) => {
        try {
          const res = await fetch(`/kick-api/channels/${encodeURIComponent(s.slug)}`, {
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) return s;
          const d = await res.json();
          const liveName = String(d?.user?.username || s.name).trim();
          const liveLogo = d?.user?.profile_pic || s.logo;
          const liveBanner = d?.banner_image?.url || s.banner;
          const liveFans = Number(d?.followers_count) || s.fans;
          return {
            ...s,
            name: liveName || s.name,
            logo: liveLogo,
            banner: liveBanner,
            fans: liveFans,
          };
        } catch {
          return s;
        }
      })
    ).then((updated) => {
      if (active) setStreamers(updated);
    });
    return () => {
      active = false;
    };
  }, []);

  const still = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const thronesMarkup = useMemo(
    () => THRONE_LEADERS.map((t) => buildThroneSvgMarkup(t.id, t)),
    []
  );

  // Build normalized rankings & stats from full showData (real Supabase RPC / local read-only endpoint)
  // or fallback to get_public_winners() if showData is not yet deployed.
  const dataset = useMemo(() => {
    if (showData && Array.isArray(showData.rankingsByCat)) {
      return showData;
    }

    const rankingsByCat = CATEGORIES.map((_, c) => {
      const rows = (winners || []).filter((w) => Number(w.category_id) === c);
      return rows
        .map((r) => {
          const mod =
            mods.find((m) => m.id === r.mod_id || m.name === r.mod_name) || {
              id: r.mod_id || `w_${c}`,
              name: r.mod_name || '—',
              color: CATEGORIES[c]?.[4] || '#ffd23f',
              img_url: '',
              banner_url: '',
              x_handle: '',
            };
          return {
            m: mod,
            c,
            n: Number(r.raw_votes || 0),
            p: Number(r.total_points || 0),
            streamerCount: null,
            fansTotal: null,
            fans: [],
            catTotalVotes: Number(r.raw_votes || 0),
          };
        })
        .sort((a, b) => b.p - a.p);
    });

    const flat = rankingsByCat.flat();
    const sumMap = new Map();
    flat.forEach((r) => {
      const prev = sumMap.get(r.m.name) || { m: r.m, n: 0, p: 0 };
      prev.n += r.n;
      prev.p += r.p;
      sumMap.set(r.m.name, prev);
    });
    const best = [...sumMap.values()].sort((a, b) => b.p - a.p).slice(0, 5);

    return {
      isReal: true,
      rankingsByCat,
      best,
      totalAccounts: null,
      totalPicks: flat.reduce((s, r) => s + r.n, 0),
      totalPoints: flat.reduce((s, r) => s + r.p, 0),
      streamerVotersCount: null,
      completedAllCount: null,
      avgCatsPerVoter: null,
      duel: null,
    };
  }, [mods, winners, showData]);

  // Build slide definitions matching level-one-show.html
  const slides = useMemo(() => {
    const out = [];
    const rgb = CATEGORIES.map((c, i) => hexToHueSat(i ? c[4] : '#ffb81f'));

    // Slide 0: Opening Curtain
    out.push({
      id: 'opening',
      hue: 35,
      sat: 75,
      ms: 7500,
      fw: 2,
      bg: <CurtainStage />,
      render: () => (
        <>
          <div className="art">
            <div className="ring" />
            <LaurelSvg />
            <div className="cup">
              <FlatTrophy catIdx={0} withLogo />
            </div>
          </div>
          <p className="sub up" style={{ '--d': '2s' }}>
            Level One تقدّم
          </p>
          <h1 className="up" style={{ '--d': '2.4s' }}>
            حفل توزيع الجوائز
          </h1>
          <h2 className="up" style={{ '--d': '2.9s' }}>
            صنّاع الترفيه
          </h2>
        </>
      ),
    });

    // Category slides
    dataset.rankingsByCat.forEach((r, c) => {
      const [hue, sat] = rgb[c];
      const cat = CATEGORIES[c];

      out.push({
        id: `cat-intro-${c}`,
        hue,
        sat,
        ms: 4800,
        fw: 2,
        bg: <MotifsBg catIdx={c} />,
        render: () => (
          <>
            <div className="art">
              <div className="ring" />
              <LaurelSvg />
              <div className="cup">
                <FlatTrophy catIdx={c} withLogo={c === 0} />
              </div>
            </div>
            <p className="sub up" style={{ '--d': '.5s' }}>
              الجائزة {c + 1} من {CATEGORIES.length}
            </p>
            <h1 className="up" style={{ '--d': '.8s' }}>
              {cat[0]}
            </h1>
            <h2 className="up" style={{ '--d': '1.2s' }}>
              {cat[1]}
            </h2>
          </>
        ),
      });

      if (!r[0]?.p) {
        out.push({
          id: `cat-empty-${c}`,
          hue,
          sat,
          ms: 2500,
          fw: 0,
          render: () => <h2>ما في أصوات في «{cat[0]}»</h2>,
        });
        return;
      }

      const topPts = r[0].p;
      const coChamps = r.filter((x) => x.p === topPts);
      const others = r.filter((x) => x.p < topPts);
      const hasTie = coChamps.length >= 2;

      // Solo rank slides before Champion Ceremony:
      // If 1st place is tied between 2+ mods, next ranked mod is 3rd place (skip fake 2nd place)
      const soloRanks = hasTie
        ? (others[0] ? [{ item: others[0], k: 2 }] : [])
        : [
            ...(others[1] ? [{ item: others[1], k: 2 }] : []),
            ...(others[0] ? [{ item: others[0], k: 1 }] : []),
          ];

      soloRanks.forEach(({ item, k }) => {
        out.push({
          id: `cat-${c}-rank-${k}-${item.m.name}`,
          hue,
          sat,
          ms: 3800,
          fw: 1,
          bg: <MotifsBg catIdx={c} />,
          render: () => (
            <div className="solo" style={{ '--p': PL[k][0] }}>
              <b className="num">{k + 1}</b>
              <p className="sub up">{cat[0]}</p>
              <h2 className="up" style={{ '--d': '.2s' }}>
                المركز {PL[k][2]}
              </h2>
              <div className="orb up" style={{ '--d': '.5s' }}>
                <ShowAvatar mod={item.m} />
                <MedalSvg k={k} />
              </div>
              <h1 className="up" style={{ '--d': '1s' }}>
                {item.m.name}
              </h1>
              <div className="pill up" style={{ '--d': '1.3s' }}>
                {item.p} نقطة · {item.n} مصوت
              </div>
            </div>
          ),
        });
      });

      // 1st place Champion Ceremony (supports both single winner and co-champions tie)
      const a = coChamps[0];
      const catTotalVotes = Number(a.catTotalVotes || r.reduce((t, v) => t + v.n, 0));
      const pct = catTotalVotes ? Math.round((a.n / catTotalVotes) * 100) : 0;
      const mergedFans = hasTie
        ? Array.from(new Set(coChamps.flatMap((x) => (Array.isArray(x.fans) ? x.fans : []))))
        : Array.isArray(a.fans)
          ? a.fans
          : [];
      const fansTotal = hasTie
        ? coChamps.reduce((s, x) => s + (x.fansTotal != null ? Number(x.fansTotal) : (x.fans || []).length), 0)
        : a.fansTotal != null
          ? Number(a.fansTotal)
          : mergedFans.length;
      const fanSlice = mergedFans.slice(0, 60);
      const stCount = a.streamerCount;
      const sameVotes = coChamps.every((x) => x.n === a.n);
      const sameStreamers = coChamps.every((x) => x.streamerCount === a.streamerCount);

      out.push({
        id: `cat-${c}-champ`,
        hue,
        sat,
        isChamp: true,
        ms: Math.min(40000, (hasTie ? 14000 : 12000) + Math.max(0, (stCount || 0) - 6) * 300),
        fw: 6,
        bg: <MotifsBg catIdx={c} />,
        render: () => (
          <div className={`champ win${hasTie ? ' co-win' : ''}`} style={{ '--m': cat[4], '--d2': cat[6] }}>
            <CeremonyScene catIdx={c} />
            <div className="info">
              <p className="sub up">{hasTie ? 'الفائزان بالتعادل بجائزة' : 'الفائز بجائزة'}</p>
              <h2 className="up" style={{ '--d': '.2s' }}>
                {cat[0]}
              </h2>

              {hasTie ? (
                <>
                  <div className="co-flips">
                    {coChamps.map((ch) => (
                      <div key={ch.m.id || ch.m.name} className="flip">
                        <div className="face">
                          <ShowAvatar mod={ch.m} />
                        </div>
                        <div className="face bk2">
                          <svg viewBox="0 0 100 100">
                            <path
                              d={starD(50, 52, 34, 15)}
                              fill="url(#gold)"
                              stroke={INK}
                              strokeWidth="3"
                              strokeLinejoin="round"
                            />
                            <text x="50" y="64" fontFamily="Lalezar" fontSize="30" textAnchor="middle" fill="#4a2400">
                              ؟
                            </text>
                          </svg>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="co-names">
                    {coChamps.map((ch, ci) => (
                      <React.Fragment key={ch.m.id || ch.m.name}>
                        {ci > 0 ? <span className="co-amp">&amp;</span> : null}
                        <h1 className="slam">{ch.m.name}</h1>
                      </React.Fragment>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="flip">
                    <div className="face">
                      <ShowAvatar mod={a.m} />
                    </div>
                    <div className="face bk2">
                      <svg viewBox="0 0 100 100">
                        <path
                          d={starD(50, 52, 34, 15)}
                          fill="url(#gold)"
                          stroke={INK}
                          strokeWidth="3"
                          strokeLinejoin="round"
                        />
                        <text x="50" y="64" fontFamily="Lalezar" fontSize="30" textAnchor="middle" fill="#4a2400">
                          ؟
                        </text>
                      </svg>
                    </div>
                  </div>
                  <h1 className="slam">{a.m.name}</h1>
                </>
              )}

              <p className="sub up" style={{ '--d': '3.2s' }}>
                {hasTie ? `${cat[1]} · تعادل في المركز الأول` : cat[1]}
              </p>
              <div className="nums">
                <div className="c up" style={{ '--d': '3.3s' }}>
                  <span className="big">
                    {hasTie && !sameVotes ? coChamps.map((x) => x.n).join(' / ') : <AnimatedNumber value={a.n} />}
                  </span>
                  {hasTie ? 'تصويت لكل منهما' : 'تصويت له'}
                </div>
                {stCount !== null && stCount !== undefined ? (
                  <>
                    <div className="c up hot" style={{ '--d': '3.45s' }}>
                      <span className="big">
                        {hasTie && !sameStreamers ? (
                          coChamps.map((x) => x.streamerCount).join(' / ')
                        ) : (
                          <AnimatedNumber value={stCount} />
                        )}
                      </span>
                      {hasTie ? 'ستريمر لكل منهما' : 'تصويت ستريمر له'}
                    </div>
                    <div className="c up" style={{ '--d': '3.6s' }}>
                      <span className="big">{pct}%</span>
                      {hasTie ? 'نسبة كل منهما' : 'نسبة التصويت'}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="c up hot" style={{ '--d': '3.45s' }}>
                      <span className="big">
                        <AnimatedNumber value={a.p} />
                      </span>
                      إجمالي النقاط
                    </div>
                    <div className="c up" style={{ '--d': '3.6s' }}>
                      <span className="big">{r.length > 1 ? `${pct}%` : 'الأول'}</span>
                      {r.length > 1 ? 'نسبة التصويت' : 'المركز الذهبي'}
                    </div>
                  </>
                )}
              </div>
              <div className="up co-shares" style={{ '--d': '4s' }}>
                {coChamps.map((ch) => (
                  <a
                    key={ch.m.id || ch.m.name}
                    className="x"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={getShareHref(ch.m, 0, c, hasTie)}
                  >
                    {hasTie ? `𝕏 انشر لـ ${ch.m.name}` : '𝕏 انشر'}
                  </a>
                ))}
              </div>
            </div>
            {fansTotal > 0 && mergedFans.length > 0 ? (
              <div className="crowd up" style={{ '--d': '4.2s' }}>
                <b>ومن الجمهور ({fansTotal})</b>
                <div>
                  <p style={{ '--t': `${Math.max(18, Math.min(mergedFans.length, 60) * 1.3)}s` }}>
                    {[0, 1].map((dup) => (
                      <React.Fragment key={dup}>
                        {fanSlice.map((fn, fi) => (
                          <span key={`${dup}-${fi}`}>
                            <bdi>{fn}</bdi>
                          </span>
                        ))}
                        {fansTotal > fanSlice.length ? (
                          <span>+{fansTotal - fanSlice.length} غيرهم</span>
                        ) : null}
                      </React.Fragment>
                    ))}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        ),
      });

      // Podium slide (if at least 2 ranked mods exist in category)
      if (r.length >= 2) {
        const podiumItems = hasTie
          ? [
              ...coChamps.map((item) => ({ item, k: 0 })),
              ...(others[0] ? [{ item: others[0], k: 2 }] : []),
            ]
          : [1, 0, 2].filter((k) => r[k]).map((k) => ({ item: r[k], k }));
        const restItems = hasTie ? others.slice(1, 4) : r.slice(3, 6);
        const startRankNum = hasTie ? coChamps.length + 2 : 4;

        out.push({
          id: `cat-${c}-podium`,
          hue,
          sat,
          ms: 7500,
          fw: 4,
          bg: <MotifsBg catIdx={c} />,
          render: () => (
            <>
              <h2 className="up">الترتيب النهائي · {cat[0]}</h2>
              <div className="pod">
                {podiumItems.map(({ item, k }, idx) => (
                  <div
                    key={item.m.id || item.m.name}
                    className={`col c${k}`}
                    style={{
                      '--p': PL[k][0],
                      '--q': PL[k][1],
                      '--d': `${k === 0 ? 1.2 + idx * 0.25 : [2.2, 1.2, 0.3][k]}s`,
                    }}
                  >
                    <i className="beam" />
                    <div className="pc up">
                      {k === 0 ? <CrownSvg /> : null}
                      <ShowBanner mod={item.m} />
                      <ShowAvatar mod={item.m} />
                      <h3>{item.m.name}</h3>
                      <p className="pts">
                        {item.p} <small>نقطة</small>
                      </p>
                      <div className="meter">
                        <s style={{ width: `${a.p ? (item.p / a.p) * 100 : 0}%` }} />
                      </div>
                      <small>{item.n} مصوت</small>
                    </div>
                    <div className="blk" style={{ '--hh': `${[17, 12, 8][k]}vh` }}>
                      <MedalSvg k={k} />
                    </div>
                  </div>
                ))}
              </div>
              {restItems.map((v, k) => (
                <p key={v.m.name} className="pill" style={{ marginInline: 4 }}>
                  {startRankNum + k}. {v.m.name} · {v.p}
                </p>
              ))}
            </>
          ),
        });
      }
    });

    // Numbers / Stats Slide (.nx)
    const top = dataset.best[0];
    const used = dataset.rankingsByCat.filter((r) => r[0]?.p);
    const fullPct =
      dataset.totalAccounts && dataset.completedAllCount != null
        ? Math.round((dataset.completedAllCount / dataset.totalAccounts) * 100)
        : 100;

    out.push({
      id: 'stats',
      hue: 205,
      sat: 75,
      ms: 15000,
      fw: 0,
      render: () => (
        <div className="nx">
          <h1 className="up">أرقام الحفل</h1>
          <div className="nx-grid">
            <div className="nx-tiles">
              <div className="nx-tile up" style={{ '--h': 200, '--d': '0.3s' }}>
                <svg className="nx-ico" viewBox="0 0 48 48">
                  <path pathLength="1" d="M24 23a9 9 0 1 0-.1 0M7 43c2-12 10-15 17-15s15 3 17 15" />
                </svg>
                <b>
                  <AnimatedNumber value={dataset.totalAccounts ?? used.length} />
                </b>
                <span>{dataset.totalAccounts != null ? 'حساب صوّت' : 'فئة مكتملة'}</span>
              </div>
              <div className="nx-tile up" style={{ '--h': 150, '--d': '0.48s' }}>
                <svg className="nx-ico" viewBox="0 0 48 48">
                  <path pathLength="1" d="M8 24h32v18H8zM15 24l5-17 17 5-4 12M20 16l4 4 7-7" />
                </svg>
                <b>
                  <AnimatedNumber value={dataset.totalPicks} />
                </b>
                <span>صوت</span>
              </div>
              <div className="nx-tile up" style={{ '--h': 42, '--d': '0.66s' }}>
                <svg className="nx-ico" viewBox="0 0 48 48">
                  <path pathLength="1" d="M24 5l6 12 13 2-10 9 3 14-12-7-12 7 3-14L5 19l13-2z" />
                </svg>
                <b>
                  <AnimatedNumber value={dataset.totalPoints} />
                </b>
                <span>نقطة</span>
              </div>
              <div className="nx-tile up" style={{ '--h': 320, '--d': '0.84s' }}>
                <svg className="nx-ico" viewBox="0 0 48 48">
                  <path pathLength="1" d="M5 12h28v24H5zM33 21l10-7v20l-10-7" />
                </svg>
                <b>
                  <AnimatedNumber value={dataset.streamerVotersCount ?? streamers.length} />
                </b>
                <span>{dataset.streamerVotersCount != null ? 'ستريمر صوّت' : 'ستريمرز Level One'}</span>
              </div>
              {dataset.totalAccounts != null ? (
                <div className="nx-tile nx-wide up" style={{ '--h': 265, '--d': '1.1s' }}>
                  <div className="nx-ring" style={{ '--p': fullPct }}>
                    <em>{fullPct}%</em>
                  </div>
                  <div>
                    <b>
                      <AnimatedNumber value={dataset.completedAllCount} />
                    </b>
                    <span>أكملوا كل الفئات العشر</span>
                    <span>بمعدل {dataset.avgCatsPerVoter} فئات لكل مصوّت</span>
                  </div>
                </div>
              ) : null}
            </div>

            {top ? (
              <div className="nx-hero up" style={{ '--d': '0.5s' }}>
                <div className="nx-photo">
                  <i />
                  <LaurelSvg />
                  <ShowAvatar mod={top.m} />
                  <svg className="nx-crown" viewBox="0 0 100 70">
                    <path d="M8 62L3 14l27 20L50 4l20 30 27-20-5 48z" />
                    <circle cx="50" cy="46" r="7" />
                  </svg>
                  {[0, 1, 2, 3, 4, 5].map((k) => (
                    <s key={k} style={{ '--k': k }}>
                      ★
                    </s>
                  ))}
                </div>
                <h2>
                  <bdi>{top.m.name}</bdi>
                </h2>
                <p>المتصدّر على كل الفئات</p>
                <p className="nx-sum">
                  <b>
                    <AnimatedNumber value={top.n} />
                  </b>{' '}
                  صوت{' '}
                  <b>
                    <AnimatedNumber value={top.p} />
                  </b>{' '}
                  نقطة
                </p>
              </div>
            ) : (
              <div />
            )}

            <div className="nx-board up" style={{ '--d': '0.8s' }}>
              <h3>أقوى خمسة</h3>
              {dataset.best.slice(0, 5).map((o, k) => (
                <div
                  key={o.m.name}
                  className="nx-row"
                  style={{
                    '--w': `${top?.p ? (o.p / top.p) * 100 : 0}%`,
                    '--d': `${1.2 + k * 0.25}s`,
                  }}
                >
                  <em>{k + 1}</em>
                  <ShowAvatar mod={o.m} />
                  <div>
                    <bdi>{o.m.name}</bdi>
                    <i>
                      <u />
                    </i>
                  </div>
                  <b>
                    <AnimatedNumber value={o.p} />
                  </b>
                </div>
              ))}
            </div>
          </div>

          {dataset.duel && dataset.duel[1] ? (
            <div className="nx-duel up" style={{ '--d': '1.8s' }}>
              <div className="nx-face">
                <ShowAvatar mod={dataset.duel[0].m} />
                <div>
                  <bdi>{dataset.duel[0].m.name}</bdi>
                  <b>
                    <AnimatedNumber value={dataset.duel[0].p} />
                  </b>
                  <small>نقطة</small>
                </div>
              </div>
              <div className="nx-vs">
                <strong>VS</strong>
                <span>أقوى منافسة: {CATEGORIES[dataset.duel[0].c][0]}</span>
                <span>
                  {dataset.duel[0].p === dataset.duel[1].p
                    ? 'تعادل تام (0 فرق)!'
                    : `الفرق ${dataset.duel[0].p - dataset.duel[1].p} نقطة`}
                </span>
              </div>
              <div className="nx-face">
                <ShowAvatar mod={dataset.duel[1].m} />
                <div>
                  <bdi>{dataset.duel[1].m.name}</bdi>
                  <b>
                    <AnimatedNumber value={dataset.duel[1].p} />
                  </b>
                  <small>نقطة</small>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ),
    });

    // Streamers Slide (.lv)
    const totalFansM = (streamers.reduce((t, x) => t + (Number(x.fans) || 0), 0) / 1000000).toFixed(2);
    out.push({
      id: 'streamers',
      hue: 115,
      sat: 75,
      ms: 20000,
      fw: 0,
      render: () => (
        <>
          <h1 className="up">ستريمرز Level One</h1>
          <p className="sub up" style={{ '--d': '0.3s' }}>
            {streamers.length} نجوم، وأكثر من {totalFansM} مليون متابع على Kick
          </p>
          <div className="lv">
            {streamers.map((x, k) => (
              <div key={x.slug} className="lv-card" style={{ '--h': x.h, '--d': `${0.5 + k * 0.22}s` }}>
                <div className="lv-ban">
                  {x.banner ? (
                    <img
                      src={x.banner}
                      referrerPolicy="no-referrer"
                      alt=""
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : null}
                </div>
                <div className="lv-av">
                  <span>{x.name[0].toUpperCase()}</span>
                  {x.logo ? (
                    <img
                      src={x.logo}
                      referrerPolicy="no-referrer"
                      alt={x.name}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : null}
                </div>
                <h3>
                  <bdi>{x.name}</bdi>
                </h3>
                <a
                  className="lv-link"
                  href={`https://kick.com/${x.name}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d={BRAND_ICONS.kick} />
                  </svg>
                  <bdi>kick.com/{x.name}</bdi>
                </a>
                <p>
                  <b>{formatFollowersK(x.fans)}</b> متابع
                </p>
              </div>
            ))}
          </div>
        </>
      ),
    });

    // Hall of Champions Slide
    out.push({
      id: 'hall',
      hue: 40,
      sat: 75,
      ms: 9000,
      fw: 8,
      render: () => (
        <>
          <h1 className="up">أبطال الحفل</h1>
          <div className="st hall">
            {used.map((r, k) => {
              const co = r.filter((x) => x.p === r[0].p);
              if (co.length >= 2) {
                return (
                  <div
                    key={r[0].c}
                    className="card co-card up"
                    style={{ '--m': safeHex(CATEGORIES[r[0].c]?.[4] || co[0].m.color), '--d': `${k * 0.2}s` }}
                  >
                    <div className="co-hall-bn">
                      {co.slice(0, 2).map((ch) => (
                        <ShowBanner key={ch.m.id || ch.m.name} mod={ch.m} />
                      ))}
                    </div>
                    <div className="co-hall-avs">
                      {co.slice(0, 2).map((ch) => (
                        <ShowAvatar key={ch.m.id || ch.m.name} mod={ch.m} />
                      ))}
                    </div>
                    <h3>{co.slice(0, 2).map((ch) => ch.m.name).join(' & ')}</h3>
                    <p>{CATEGORIES[r[0].c][0]} (تعادل)</p>
                    <div className="co-hall-xs">
                      {co.slice(0, 2).map((ch) => (
                        <a
                          key={ch.m.id || ch.m.name}
                          className="x"
                          target="_blank"
                          rel="noopener noreferrer"
                          href={getShareHref(ch.m, 0, r[0].c, true)}
                        >
                          𝕏 {ch.m.name}
                        </a>
                      ))}
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={r[0].c}
                  className="card up"
                  style={{ '--m': safeHex(r[0].m.color), '--d': `${k * 0.2}s` }}
                >
                  <ShowBanner mod={r[0].m} />
                  <ShowAvatar mod={r[0].m} />
                  <h3>{r[0].m.name}</h3>
                  <p>{CATEGORIES[r[0].c][0]}</p>
                  <a
                    className="x"
                    target="_blank"
                    rel="noopener noreferrer"
                    href={getShareHref(r[0].m, 0, r[0].c)}
                  >
                    𝕏 انشر
                  </a>
                </div>
              );
            })}
          </div>
          <h2 className="up" style={{ '--d': '2.5s' }}>
            شكراً لكم
          </h2>
        </>
      ),
    });

    // Two Thrones Slide — static as requested
    out.push({
      id: 'thrones',
      hue: 28,
      sat: 75,
      ms: 11000,
      fw: 6,
      render: () => (
        <>
          <h1 className="up">ملوك خلف الكواليس</h1>
          <div className="thr">
            {thronesMarkup.map((markup, k) => (
              <div key={THRONE_LEADERS[k].id} style={{ '--d': `${0.3 + k * 0.5}s` }}>
                <svg viewBox="0 0 600 810" dangerouslySetInnerHTML={{ __html: markup }} />
              </div>
            ))}
          </div>
        </>
      ),
    });

    // Makers Credits Slide — static as requested
    out.push({
      id: 'makers',
      hue: 265,
      sat: 75,
      ms: 0,
      fw: 8,
      render: () => (
        <>
          <p className="sub up">ختام الحفل</p>
          <h1 className="up" style={{ '--d': '0.15s' }}>
            تم عمل هذه الفعالية بالكامل من قبل
          </h1>
          <div className="mks">
            {MAKERS.map(([n, role, x, k, avSrc, bgSrc, color], idx) => (
              <article
                key={n}
                className="mk"
                style={{ '--m': color, '--d': `${0.4 + idx * 0.45}s` }}
              >
                <div className="in2">
                  <img className="mb" src={bgSrc} alt="" />
                  <img className="ma" src={avSrc} alt={n} />
                  <h2>{n}</h2>
                  <p>{role}</p>
                  <a href={`https://x.com/${x}`} target="_blank" rel="noopener noreferrer">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d={BRAND_ICONS.x} />
                    </svg>
                    <bdi dir="ltr">@{x}</bdi>
                  </a>
                  <a href={`https://kick.com/${k}`} target="_blank" rel="noopener noreferrer">
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path d={BRAND_ICONS.kick} />
                    </svg>
                    <bdi dir="ltr">@{k}</bdi>
                  </a>
                </div>
              </article>
            ))}
          </div>
          <div>
            <button type="button" className="again" onClick={() => goTo(0)}>
              إعادة العرض
            </button>
            <button type="button" className="again" onClick={() => onCloseRef.current?.()}>
              العودة للموقع
            </button>
          </div>
        </>
      ),
    });

    return out;
  }, [dataset, streamers, thronesMarkup]);

  slidesRef.current = slides;

  const boom = useCallback((x, y, h) => {
    const tier = perfTierRef.current;
    const count = tier === 'high' ? 85 : tier === 'balanced' ? 42 : 20;
    const cap = tier === 'high' ? 320 : tier === 'balanced' ? 150 : 65;
    if (particlesRef.current.length >= cap) {
      particlesRef.current.splice(0, Math.min(count, particlesRef.current.length));
    }
    for (let k = 0; k < count; k++) {
      const a = Math.random() * 6.28;
      const v = 2 + Math.random() * 8;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        l: 1,
        h: h + Math.random() * 70 - 20,
        r: 2 + Math.random() * 3,
      });
    }
  }, []);

  const confetti = useCallback(() => {
    const tier = perfTierRef.current;
    const count = tier === 'high' ? 200 : tier === 'balanced' ? 100 : 48;
    const cap = tier === 'high' ? 360 : tier === 'balanced' ? 170 : 75;
    if (particlesRef.current.length >= cap) {
      particlesRef.current.splice(0, Math.min(count, particlesRef.current.length));
    }
    for (let k = 0; k < count; k++) {
      particlesRef.current.push({
        x: Math.random() * window.innerWidth,
        y: -Math.random() * window.innerHeight * 0.6,
        vx: 0,
        vy: 2.5 + Math.random() * 3,
        l: 1,
        e: 2,
        a: Math.random() * 6,
        h: [45, 38, 28, 52][k % 4],
        r: 3 + Math.random() * 4,
      });
    }
  }, []);

  const fit = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const inner = root.querySelector('.s:not(.out) .in');
    if (!inner) return;
    inner.style.scale = '1';
    const scale = Math.min(
      1,
      (window.innerHeight - 28) / Math.max(1, inner.offsetHeight),
      (window.innerWidth - 16) / Math.max(1, inner.scrollWidth)
    );
    inner.style.scale = String(scale);
  }, []);

  const goTo = useCallback(
    (next) => {
      setSlideIdx(((next % slides.length) + slides.length) % slides.length);
      setWipeKey((k) => k + 1);
      setFlashKey((k) => k + 1);
    },
    [slides.length]
  );

  // Canvas particle animation loop + real-time FPS/jank detector
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d', { alpha: true });
    let raf = 0;
    const mountedAt = performance.now();
    let lastTs = mountedAt;
    let lastDrawTs = mountedAt;
    let avgDt = 16.7;
    let slowStreak = 0;
    let w = 0;
    let h = 0;

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) {
        lastTs = now;
        lastDrawTs = now;
        return;
      }

      const dt = now - lastTs;
      lastTs = now;

      // Measure live frame time after initial 900ms warmup to auto-adapt if device lags
      if (now - mountedAt > 900 && dt > 0 && dt < 250) {
        avgDt = avgDt * 0.85 + dt * 0.15;
        const curTier = perfTierRef.current;
        if (curTier === 'high') {
          if (dt > 28) slowStreak += 1;
          else slowStreak = Math.max(0, slowStreak - 1);
          if (avgDt > 25 || slowStreak >= 10) {
            slowStreak = 0;
            avgDt = 18;
            perfTierRef.current = 'balanced';
            setPerfTier('balanced');
          }
        } else if (curTier === 'balanced') {
          if (dt > 40) slowStreak += 1;
          else slowStreak = Math.max(0, slowStreak - 1);
          if (avgDt > 36 || slowStreak >= 12) {
            slowStreak = 0;
            avgDt = 24;
            perfTierRef.current = 'light';
            setPerfTier('light');
          }
        }
      }

      const tier = perfTierRef.current;
      const minInterval = tier === 'light' ? 30 : 0;
      if (minInterval && now - lastDrawTs < minInterval) {
        return;
      }
      const stepFactor = Math.min(2.5, Math.max(0.5, (now - lastDrawTs) / 16.67));
      lastDrawTs = now;

      const dpr = tier === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : tier === 'balanced' ? 1 : 0.8;
      const targetW = Math.max(1, Math.floor(window.innerWidth * dpr));
      const targetH = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (cv.width !== targetW || cv.height !== targetH || w !== window.innerWidth || h !== window.innerHeight) {
        w = window.innerWidth;
        h = window.innerHeight;
        cv.width = targetW;
        cv.height = targetH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      ctx.clearRect(0, 0, w, h);

      const emberChance = tier === 'high' ? 0.32 : tier === 'balanced' ? 0.14 : 0;
      if (emberChance && Math.random() < emberChance) {
        particlesRef.current.push({
          x: Math.random() * w,
          y: h,
          vx: 0,
          vy: -1 - Math.random() * 1.5,
          l: 1,
          h: 40,
          r: 1 + Math.random() * 2,
          e: 1,
        });
      }

      const list = particlesRef.current;
      if (!list.length) return;

      ctx.globalCompositeOperation = tier === 'light' ? 'source-over' : 'lighter';
      let writeIdx = 0;
      for (let idx = 0; idx < list.length; idx++) {
        const p = list[idx];
        p.x += p.vx * stepFactor;
        p.y += p.vy * stepFactor;
        if (!p.e) {
          p.vy += 0.09 * stepFactor;
          p.vx *= Math.pow(0.98, stepFactor);
        }
        p.l -= (p.e ? 0.004 : 0.012) * stepFactor;
        if (p.l <= 0) continue;
        list[writeIdx++] = p;

        ctx.fillStyle = `hsla(${p.h},100%,65%,${p.l})`;
        ctx.beginPath();
        if (p.e === 2) {
          p.a += 0.12 * stepFactor;
          p.x += Math.sin(p.a) * 1.2 * stepFactor;
          if (tier === 'light') {
            ctx.rect(p.x - p.r, p.y - p.r * 0.6, p.r * 2, p.r * 1.2);
          } else {
            ctx.ellipse(p.x, p.y, p.r * 1.6, p.r * Math.abs(Math.cos(p.a)) + 0.6, p.a / 3, 0, 7);
          }
        } else {
          ctx.arc(p.x, p.y, p.r, 0, 7);
        }
        ctx.fill();
      }
      list.length = writeIdx;
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Per-slide effects: fit, fireworks, confetti, auto-advance
  useEffect(() => {
    const s = slidesRef.current[slideIdx];
    if (!s) return;

    fit();
    const fitTimer = setTimeout(fit, 350);

    const root = rootRef.current;
    const section = root?.querySelector('.s:not(.out)');
    if (section?.getAnimations) {
      section.getAnimations({ subtree: true }).forEach((a) => {
        if (a.effect?.getTiming?.().iterations !== Infinity) {
          a.playbackRate = 1.35;
        }
      });
    }

    const fwTimers = [];
    for (let k = 0; k < (s.fw || 0); k++) {
      fwTimers.push(
        setTimeout(() => {
          boom(
            window.innerWidth * (0.12 + Math.random() * 0.76),
            window.innerHeight * (0.1 + Math.random() * 0.45),
            s.hue
          );
        }, 650 + k * 300)
      );
    }

    if (slideIdx === 0 && !still) {
      fwTimers.push(
        setTimeout(() => {
          confetti();
          boom(window.innerWidth * 0.3, window.innerHeight * 0.3, 45);
          boom(window.innerWidth * 0.7, window.innerHeight * 0.3, 30);
        }, 2000)
      );
    }

    if (s.isChamp && !still) {
      fwTimers.push(setTimeout(confetti, 2100));
    }

    clearInterval(partyRef.current);
    if (!s.ms && !still) {
      partyRef.current = setInterval(() => {
        if (document.hidden) return;
        boom(
          window.innerWidth * (0.08 + Math.random() * 0.84),
          window.innerHeight * (0.08 + Math.random() * 0.4),
          Math.random() * 360
        );
      }, perfTierRef.current === 'light' ? 1100 : 650);
    }

    clearTimeout(timerRef.current);
    if (s.ms) {
      const mult =
        slideIdx === 0 ? 1 : s.isChamp ? 0.9 : s.fw === 4 ? 0.75 : 0.6;
      timerRef.current = setTimeout(() => goTo(slideIdx + 1), s.ms * mult);
    }

    return () => {
      clearTimeout(fitTimer);
      clearTimeout(timerRef.current);
      clearInterval(partyRef.current);
      fwTimers.forEach(clearTimeout);
    };
  }, [slideIdx, slides.length, still, fit, boom, confetti, goTo]);

  // Resize & Keyboard shortcuts
  useEffect(() => {
    const onResize = () => fit();
    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === ' ') {
        e.preventDefault();
        goTo(slideIdx + 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(slideIdx - 1);
      } else if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen?.();
        } else {
          onCloseRef.current?.();
        }
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fit, goTo, slideIdx]);

  // Play ceremony music (/7654678.mp3) automatically when the show starts
  useEffect(() => {
    const audio = new Audio('/7654678.mp3');
    audio.loop = true;
    audio.volume = 0.85;
    audio.preload = 'auto';
    audioRef.current = audio;

    let unlocked = false;
    const tryPlay = () => {
      if (!audioRef.current) return;
      const p = audioRef.current.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          unlocked = true;
          setAudioStatus('playing');
        }).catch(() => {
          setAudioStatus((prev) => (prev === 'muted' ? 'muted' : 'blocked'));
        });
      }
    };

    tryPlay();

    const unlockOnGesture = () => {
      if (unlocked || !audioRef.current || audioRef.current.muted) return;
      tryPlay();
    };

    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture);

    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, []);

  const toggleAudio = useCallback((e) => {
    e?.stopPropagation?.();
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused || audio.muted) {
      audio.muted = false;
      audio
        .play()
        .then(() => setAudioStatus('playing'))
        .catch(() => setAudioStatus('blocked'));
    } else {
      audio.muted = true;
      setAudioStatus('muted');
    }
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      rootRef.current?.requestFullscreen?.();
    }
  };

  const current = slides[slideIdx] || slides[0];

  return (
    <div
      ref={rootRef}
      className={`l1-show-root l1-perf-${perfTier}`}
      style={{
        '--h': current.hue,
        '--s': `${current.sat || 75}%`,
        background: `hsl(${current.hue} ${current.sat || 75}% 9%)`,
      }}
      onDoubleClick={toggleFullscreen}
      role="dialog"
      aria-modal="true"
      aria-label="حفل توزيع جوائز Level One"
    >
      {needsOwnDefs ? <TrophyDefs /> : null}
      <div className="l1-show-bg">
        <i />
        <i />
        <b />
        <u />
        <u />
      </div>

      <canvas ref={canvasRef} className="l1-show-fx" />

      {slideIdx > 0 && perfTier !== 'light' ? (
        <div key={wipeKey} className="l1-show-wipe">
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <i key={k} style={{ animationDelay: `${k * 0.05}s` }} />
          ))}
        </div>
      ) : null}

      <div
        className="l1-show-pg"
        style={{ width: `${((slideIdx + 1) / slides.length) * 100}%` }}
      />

      {!still && flashKey > 0 && perfTier === 'high' ? (
        <i key={`fl-${flashKey}`} className="l1-show-fl" style={{ '--h': current.hue }} />
      ) : null}

      <section key={current.id} className="s" style={{ '--h': current.hue }}>
        {current.bg || null}
        <div className="in">{current.render()}</div>
      </section>

      <button
        type="button"
        className={`l1-show-snd${audioStatus === 'blocked' ? ' need' : ''}`}
        onClick={toggleAudio}
        onDoubleClick={(e) => e.stopPropagation()}
        title={audioStatus === 'muted' ? 'تشغيل الصوت' : 'كتم الصوت'}
        aria-label={audioStatus === 'muted' ? 'تشغيل الصوت' : 'كتم الصوت'}
      >
        {audioStatus === 'blocked'
          ? '🔊 اضغط لتشغيل أغنية الحفل'
          : audioStatus === 'muted'
            ? '🔇'
            : '🔊'}
      </button>
    </div>
  );
});
