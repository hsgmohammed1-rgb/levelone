const CATEGORY_COUNT = 10;

export function buildShowDataset({ mods = [], votes = [], streamerWeights = [] }) {
  const visibleMods = (mods || []).filter((m) => !m.is_hidden);
  const modById = new Map(visibleMods.map((m) => [Number(m.id), m]));
  const modByName = new Map(visibleMods.map((m) => [String(m.name || '').trim(), m]));

  const weightMap = new Map();
  for (const sw of streamerWeights || []) {
    if (sw?.voter_token) {
      weightMap.set(sw.voter_token, Number(sw.weight) === 5 ? 5 : 1);
    }
  }

  const voterMap = new Map();
  const catBuckets = Array.from({ length: CATEGORY_COUNT }, () => new Map());
  const catVoteCounts = Array.from({ length: CATEGORY_COUNT }, () => 0);

  for (const v of votes || []) {
    const token = v?.voter_token;
    const catId = Number(v?.category_id);
    if (!token) continue;

    if (!voterMap.has(token)) {
      voterMap.set(token, {
        isStreamer: weightMap.get(token) === 5,
        cats: new Set(),
      });
    }
    if (Number.isInteger(catId) && catId >= 0 && catId < CATEGORY_COUNT) {
      voterMap.get(token).cats.add(catId);
    }

    const mod = modById.get(Number(v?.mod_id)) || modByName.get(String(v?.mod_name || '').trim());
    if (!mod) continue;
    const modCats = Array.isArray(mod.categories) ? mod.categories.map(Number) : [];
    if (!Number.isInteger(catId) || catId < 0 || catId >= CATEGORY_COUNT || !modCats.includes(catId)) {
      continue;
    }

    catVoteCounts[catId] += 1;
    const bucket = catBuckets[catId];
    let entry = bucket.get(mod.id);
    if (!entry) {
      entry = {
        m: {
          id: mod.id,
          name: mod.name,
          color: mod.color,
          img_url: mod.img_url,
          banner_url: mod.banner_url,
          x_handle: mod.x_handle || '',
        },
        c: catId,
        n: 0,
        p: 0,
        streamerCount: 0,
        fansTotal: 0,
        fans: [],
      };
      bucket.set(mod.id, entry);
    }

    const isStreamer = weightMap.get(token) === 5;
    entry.n += 1;
    entry.p += isStreamer ? 5 : 1;
    if (isStreamer) {
      entry.streamerCount += 1;
    } else {
      entry.fansTotal += 1;
      const cleanName = String(v?.voter_name || '').trim();
      if (cleanName && entry.fans.length < 80) {
        entry.fans.push(cleanName);
      }
    }
  }

  const rankingsByCat = catBuckets.map((bucket, catId) => {
    const totalInCat = catVoteCounts[catId];
    return [...bucket.values()]
      .map((entry) => ({ ...entry, catTotalVotes: totalInCat }))
      .sort((a, b) => b.p - a.p || b.n - a.n || String(a.m.name).localeCompare(String(b.m.name)));
  });

  const flat = rankingsByCat.flat();
  const sumMap = new Map();
  for (const r of flat) {
    const cur = sumMap.get(r.m.id) || { m: r.m, n: 0, p: 0 };
    cur.n += r.n;
    cur.p += r.p;
    sumMap.set(r.m.id, cur);
  }
  const best = [...sumMap.values()].sort((a, b) => b.p - a.p || b.n - a.n).slice(0, 5);

  const totalAccounts = voterMap.size;
  const totalPicks = (votes || []).length;
  const totalPoints = flat.reduce((s, r) => s + r.p, 0);

  let streamerVotersCount = 0;
  let completedAllCount = 0;
  for (const info of voterMap.values()) {
    if (info.isStreamer) streamerVotersCount += 1;
    if (info.cats.size >= CATEGORY_COUNT) completedAllCount += 1;
  }

  const usedWithTop2 = rankingsByCat.filter((r) => r[0]?.p > 0 && r[1]?.p > 0);
  const close = [...usedWithTop2].sort(
    (a, b) => a[0].p - a[1].p - (b[0].p - b[1].p)
  )[0];

  return {
    isReal: true,
    rankingsByCat,
    best,
    totalAccounts,
    totalPicks,
    totalPoints,
    streamerVotersCount,
    completedAllCount,
    avgCatsPerVoter: totalAccounts ? (totalPicks / totalAccounts).toFixed(1) : '0.0',
    duel: close ? [close[0], close[1]] : null,
  };
}
