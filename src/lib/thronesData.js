export const THRONE_LEADERS = [
  {
    id: 'throne_badr',
    slug: 'iiibadr',
    aliases: ['iiibadr', '1libadr', 'badr', 'throne_badr'],
    name: 'IIIBADR',
    color: '#ff6a13',
    kick: 'iiiBADR',
    x_handle: '1libadr',
    discord: '',
    img_url: '/thrones/badr-x-avatar.jpg',
    banner_url: '/thrones/badr-x-banner.jpg',
    throneSrc: '/thrones/iiibadr.jpeg',
    iw: 700,
    ih: 700,
    z: 1.9,
    x: -16.8,
    y: 40.6,
    categories: [5],
    isThroneLeader: true,
    roleTitle: '👑 قائد ما وراء الكواليس · العرش الأول',
    bio: 'أحد قادة وركائز العمل الصامت وراء الكواليس في Level One',
  },
  {
    id: 'throne_abdallah',
    slug: 'iabo3tab',
    aliases: ['iabo3tab', 'abdallah', 'abdallah_alotaibi', 'abdallah alotaibi', 'throne_abdallah'],
    name: 'Abdallah Alotaibi',
    color: '#ff6a13',
    kick: '',
    x_handle: 'iAbo3tab',
    discord: '',
    img_url: '/thrones/abdallah-avatar.jpg',
    banner_url: '/thrones/abdallah-banner.jpg',
    throneSrc: '/thrones/abdallah.jpeg',
    iw: 379,
    ih: 379,
    z: 1.18,
    x: -9.2,
    y: 4.3,
    categories: [5],
    isThroneLeader: true,
    roleTitle: '👑 قائد ما وراء الكواليس · العرش الثاني',
    bio: 'أحد قادة وركائز العمل الصامت وراء الكواليس في Level One',
  },
];

export function findThroneLeaderBySlug(slugKey) {
  const key = decodeURIComponent(String(slugKey || '')).trim().replace(/\/+$/, '').toLowerCase();
  if (!key) return null;
  return (
    THRONE_LEADERS.find(
      (t) =>
        t.slug === key ||
        t.aliases.includes(key) ||
        t.name.toLowerCase() === key ||
        t.name.replace(/\s+/g, '_').toLowerCase() === key
    ) || null
  );
}
