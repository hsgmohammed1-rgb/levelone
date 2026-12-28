export const ADMIN_PATH = (import.meta.env.VITE_ADMIN_PATH || '/ops-l1-9f4a-portal').replace(/\/+$/, '');
export const SITE_URL = import.meta.env.VITE_SITE_URL || '';
export const EVENT_NAME = 'Level One';
export const MAX_TWEET_LEN = 270;
export const DEFAULT_END_AT = '2027-01-01T00:00:00+03:00';

// [name, subtitle, pixelShape, handles, mainColor, lightColor, darkColor, pixelIconRows]
export const CATEGORIES = [
  ['أفضل مود', 'الكامل المتكامل', '9988888765421112455', 1, '#ffc21a', '#ffe98a', '#d97300', [21, 31, 31, 0, 31]],
  ['أكثر مود متواجد', 'ما يعرف شي اسمه أوفلاين', '77666666654321111355', 1, '#2fd6c8', '#a8fff4', '#0f8a86', [14, 21, 23, 17, 14]],
  ['أكثر مود محبوب', 'حبيب الكل', '7899998876421112466', 2, '#ff4d7d', '#ffb3c8', '#b01248', [10, 31, 31, 14, 4]],
  ['أكثر مود يضحك', 'ضحكة الشات', '9876787654211123455', 2, '#9be22d', '#e2ff9e', '#4f8f0a', [10, 10, 0, 17, 14]],
  ['أكثر مود يتفاعل بالشات', 'أصابعه ما توقف', '6899999986321112566', 0, '#3aa0ff', '#b5dcff', '#1457b8', [31, 21, 31, 8, 16]],
  ['أكثر مود يشتغل ورا الكواليس', 'الجندي المجهول', '4567887654321222677', 1, '#b9c2d0', '#f2f6ff', '#66718a', [21, 14, 27, 14, 21]],
  ['أكثر مود مبدع', 'أفكاره من كوكب ثاني', '3578888875422112345', 0, '#a866ff', '#dcc2ff', '#5a22b0', [14, 17, 14, 14, 4]],
  ['أفضل مود ينظم فعاليات بالشات', 'مهندس الفعاليات', 'a977666654321112377', 2, '#ff6a13', '#ffb985', '#b33a00', [30, 31, 30, 16, 16]],
  ['أكثر مود تعاوناً', 'أول واحد يفزع', '8877654566542112466', 1, '#22c16b', '#a9ffcf', '#0c7a3e', [28, 20, 31, 5, 7]],
  ['مود السنة', 'التاج الأكبر', 'bbaaaaa987653224788', 2, '#ffd23f', '#fff7cc', '#d98a00', [4, 14, 31, 14, 27]],
];

export const BRAND_ICONS = {
  kick: 'M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z',
  x: 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
  discord:
    'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z',
};

export const UI_ICONS = {
  link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3M12 15v2',
  add: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M19 7v6M16 10h6',
  change: 'M4 8h14l-4-4M20 16H6l4 4',
  edit: 'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3',
  name: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-7 8-7s8 3 8 7',
  find: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5',
  cup: 'M7 4h10v5a5 5 0 01-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 14v4M8 21h8',
  send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  go: 'M14 5l-7 7 7 7',
  back: 'M10 5l7 7-7 7',
  x0: 'M6 6l12 12M18 6L6 18',
  img: 'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M16 9h.01',
  ok: 'M5 13l4 4L19 7',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  streamer: 'M12 3l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z',
};

export const ADMIN_SECTIONS = [
  { key: 'home', label: 'الرئيسية', desc: 'الإحصائيات العامة والنظرة الشاملة', icon: 'M3 11l9-8 9 8M5 10v10h14V10' },
  { key: 'res', label: 'النتائج', desc: 'فرز الأصوات والترتيب المباشر', icon: 'M7 4h10v5a5 5 0 01-10 0zM7 6H3c0 4 2 5 4 5M17 6h4c0 4-2 5-4 5M12 14v5M8 21h8' },
  { key: 'mods', label: 'المرشحين', desc: 'إدارة المودات والصور والبانر والفئات', icon: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M17 4a4 4 0 010 7M18 14c2 1 4 3 4 7' },
  { key: 'ord', label: 'الترتيب', desc: 'تعديل أماكن وترتيب المودات لكل جائزة', icon: 'M4 6h12M4 12h12M4 18h8M17 4v16M14 7l3-3 3 3M14 17l3 3 3-3' },
  { key: 'req', label: 'الطلبات', desc: 'مراجعة طلبات الانضمام والتعديل', icon: 'M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5' },
  { key: 'sup', label: 'الدعم', desc: 'تذاكر الدعم الفني وحالتها', icon: 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H4zM17 14h3v6h-3z' },
  { key: 'vot', label: 'المصوتين', desc: 'كشف المصوتين واختياراتهم', icon: 'M5 12l5 5 9-10' },
  { key: 'str', label: 'الستريمرز', desc: 'تفعيل تصويت الستريمر (5 نقاط)', icon: 'M12 3l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z' },
  { key: 'win', label: 'الفائزين', desc: 'النتائج النهائية وإعلان الفائزين', icon: 'M5 8l4 4 3-7 3 7 4-4-2 11H7z' },
  { key: 'msg', label: 'الرسائل', desc: 'إرسال رسائل مباشرة أو عامة للمصوتين', icon: 'M4 5h16v11H9l-5 4z' },
  { key: 'usr', label: 'المستخدمين', desc: 'حسابات المستخدمين، البلوك، الإيقاف، وحظر الإنترنت (IP)', icon: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM17 8l5 5M22 8l-5 5' },
  { key: 'acc', label: 'الحسابات', desc: 'إنشاء وإدارة حسابات الإدارة وصلاحياتهم', icon: 'M8 14a4 4 0 100-8 4 4 0 000 8zM12 10h9M18 10v4' },
  { key: 'log', label: 'السجل', desc: 'سجل العمليات الإدارية والتدقيق', icon: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4' },
  { key: 'ctl', label: 'التحكم', desc: 'فتح/إغلاق التصويت، الموعد، والتصدير', icon: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' },
];

export const ADMIN_PRESETS = [
  { id: 'super', label: '👑 مدير كامل (كل الأقسام)', sections: ADMIN_SECTIONS.map((s) => s.key) },
  { id: 'mod_supervisor', label: '🛡️ مسؤول المودات والطلبات والمشرفين', sections: ['mods', 'req', 'ord', 'acc'] },
  { id: 'support', label: '🎧 دعم فني فقط', sections: ['sup', 'msg'] },
  { id: 'requests', label: '📥 مراجع طلبات المودات فقط', sections: ['req', 'mods'] },
  { id: 'viewer', label: '👁️ مشاهد النتائج والفائزين فقط', sections: ['res', 'win'] },
  { id: 'streamers', label: '⭐ مسؤول الستريمرز فقط', sections: ['str'] },
];

export function getModCategoryOrder(mod, catIdx) {
  const map = mod?.category_orders;
  if (map && typeof map === 'object') {
    const val = map[catIdx] ?? map[String(catIdx)];
    if (val !== undefined && val !== null && val !== '') {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  const globalOrder = Number(mod?.sort_order ?? 0);
  return Number.isFinite(globalOrder) && globalOrder > 0 ? globalOrder : 99999;
}

export function sortModsForCategory(list, catIdx) {
  return [...(list || [])].sort((a, b) => {
    const ca = getModCategoryOrder(a, catIdx);
    const cb = getModCategoryOrder(b, catIdx);
    if (ca !== cb) return ca - cb;
    const ga = Number(a?.sort_order) > 0 ? Number(a.sort_order) : 99999;
    const gb = Number(b?.sort_order) > 0 ? Number(b.sort_order) : 99999;
    if (ga !== gb) return ga - gb;
    return Number(a?.id ?? 0) - Number(b?.id ?? 0);
  });
}

export function buildEndOrderForMod(allMods, targetCats, existingMod = null) {
  const list = Array.isArray(allMods) ? allMods : [];
  const cats = Array.isArray(targetCats) ? targetCats.map(Number).filter(Number.isFinite) : [];
  const maxGlobal = list.reduce(
    (mx, m) => Math.max(mx, Number(m?.sort_order) > 0 ? Number(m.sort_order) : 0),
    0
  );

  const nextSortOrder =
    existingMod && Number(existingMod.sort_order) > 0
      ? Number(existingMod.sort_order)
      : Math.max(maxGlobal, list.length) + 1;

  const baseCatMap =
    existingMod?.category_orders && typeof existingMod.category_orders === 'object'
      ? { ...existingMod.category_orders }
      : {};
  const prevCats = new Set((existingMod?.categories || []).map(Number));

  for (const catId of cats) {
    const key = String(catId);
    const hasExplicit =
      baseCatMap[key] !== undefined && baseCatMap[key] !== null && Number(baseCatMap[key]) > 0;
    if (existingMod && prevCats.has(catId) && hasExplicit) continue;
    if (existingMod && prevCats.has(catId) && Number(existingMod.sort_order) > 0) continue;

    const maxInCat = list
      .filter((m) => (!existingMod || m.id !== existingMod.id) && (m.categories || []).includes(catId))
      .reduce((mx, m) => {
        const ord = getModCategoryOrder(m, catId);
        return Number.isFinite(ord) && ord < 90000 ? Math.max(mx, ord) : mx;
      }, 0);
    baseCatMap[key] = maxInCat + 1;
  }

  return { sort_order: nextSortOrder, category_orders: baseCatMap };
}

export function cleanHandle(v) {
  return String(v || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter|kick|discord)\.(com|gg)\/?/i, '')
    .replace(/^@/, '')
    .split(/[\/?#]/)[0]
    .trim();
}

export function isValidPicUrl(v) {
  return /^(https:\/\/|data:image\/|\/[\w./-]+$)/.test(v || '');
}

export function safeHex(v) {
  return /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#ff6a13';
}

export function socialLink(kind, val) {
  if (/^https?:\/\//i.test(val)) return val;
  const h = cleanHandle(val);
  if (kind === 'kick') return 'https://kick.com/' + encodeURIComponent(h);
  if (kind === 'x') return 'https://x.com/' + encodeURIComponent(h);
  return 'https://discord.gg/' + encodeURIComponent(h);
}

export function getModSlug(m) {
  if (m.slug) return m.slug;
  const k = cleanHandle(m.kick);
  if (/^[\w.-]+$/.test(k)) return k.toLowerCase();
  return String(m.name || '').trim().replace(/\s+/g, '_');
}
