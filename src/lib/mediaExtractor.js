import { supabase } from './supabase';
import { cleanHandle } from './constants';

export async function extractFromKick(rawHandle) {
  const clean = cleanHandle(rawHandle);
  if (!clean) throw new Error('اكتب يوزر كيك أول');

  const candidates = [clean];
  if (clean.includes('_')) {
    candidates.push(clean.replace(/_/g, '-'));
  }

  for (const slug of candidates) {
    const urls = [
      `/kick-api/channels/${encodeURIComponent(slug)}`,
      `https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`,
    ];
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) continue;
        const data = await res.json();
        const img = data?.user?.profile_pic || '';
        const banner = data?.banner_image?.url || '';
        if (img || banner) {
          return { img, banner, resolvedSlug: slug };
        }
      } catch {
        // try next candidate
      }
    }
  }

  throw new Error('ما لقينا قناة كيك بهاليوزر أو تعذر الاتصال بـ Kick');
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image_load_failed'));
    img.src = src;
  });
}

export async function compressToBlob(source, targetW, targetH) {
  let objectUrl = '';
  let srcUrl = '';
  let fetchedBlob = null;
  try {
    if (source instanceof Blob) {
      fetchedBlob = source;
      objectUrl = URL.createObjectURL(source);
      srcUrl = objectUrl;
    } else {
      srcUrl = String(source || '');
      // Fetch remote HTTPS images as CORS Blob first so canvas never taints
      if (/^https:\/\//i.test(srcUrl)) {
        try {
          const res = await fetch(srcUrl, { mode: 'cors', signal: AbortSignal.timeout(7000) });
          if (res.ok) {
            const b = await res.blob();
            if (b && b.size > 0 && b.type.startsWith('image/')) {
              fetchedBlob = b;
              objectUrl = URL.createObjectURL(b);
              srcUrl = objectUrl;
            }
          }
        } catch {
          // fallback to direct Image load below
        }
      }
    }
    if (!srcUrl) return null;

    try {
      const im = await loadImageElement(srcUrl);
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(targetW / im.width, targetH / im.height);
      const dx = (targetW - im.width * scale) / 2;
      const dy = (targetH - im.height * scale) / 2;
      ctx.drawImage(im, dx, dy, im.width * scale, im.height * scale);

      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.86));
      if (blob) return blob;
    } catch {
      if (fetchedBlob) return fetchedBlob;
      if (typeof source === 'string' && /^https:\/\//i.test(source)) {
        try {
          const res = await fetch(source, { signal: AbortSignal.timeout(7000) });
          if (res.ok) {
            const b = await res.blob();
            if (b && b.size > 0 && b.type.startsWith('image/')) return b;
          }
        } catch {
          // ignore
        }
      }
    }
    return fetchedBlob;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadBlobToStorage(blob, folder = 'requests', suffix = 'media') {
  if (!blob) return '';
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const rand = Math.random().toString(36).slice(2, 10);
  const path = `${folder}/${Date.now()}-${rand}-${suffix}.${ext}`;

  const { error } = await supabase.storage.from('mod-media').upload(path, blob, {
    contentType: blob.type || 'image/jpeg',
    cacheControl: '31536000',
    upsert: true,
  });

  if (error) {
    throw new Error('تعذر رفع الصورة إلى التخزين: ' + error.message);
  }

  const { data } = supabase.storage.from('mod-media').getPublicUrl(path);
  return data?.publicUrl || '';
}

export function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Extracts a vivid accent color from an avatar/logo image URL or Blob.
 * Falls back cleanly to #ff8a1f / #53fc18 if CORS blocks pixel reads.
 */
export async function extractDominantColorFromImage(source, fallback = '#ff8a1f') {
  if (!source) return fallback;
  let objectUrl = '';
  try {
    let srcUrl = '';
    if (source instanceof Blob) {
      objectUrl = URL.createObjectURL(source);
      srcUrl = objectUrl;
    } else if (/^https?:\/\//i.test(String(source))) {
      try {
        const res = await fetch(source, { mode: 'cors', signal: AbortSignal.timeout(4500) });
        if (res.ok) {
          const blob = await res.blob();
          if (blob && blob.size > 0) {
            objectUrl = URL.createObjectURL(blob);
            srcUrl = objectUrl;
          }
        }
      } catch {
        srcUrl = String(source);
      }
      if (!srcUrl) srcUrl = String(source);
    } else {
      srcUrl = String(source);
    }

    const im = await loadImageElement(srcUrl);
    const size = 36;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    // Bucket quantized RGB colors weighted by saturation & luminance vibrancy
    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max < 36 || min > 230) continue; // skip near-black / near-white

      const sat = max > 0 ? (max - min) / max : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const weight = 0.25 + sat * 3.2 + (1 - Math.abs(lum - 0.55));

      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const cur = buckets.get(key) || { w: 0, r: 0, g: 0, b: 0 };
      cur.w += weight;
      cur.r += r * weight;
      cur.g += g * weight;
      cur.b += b * weight;
      buckets.set(key, cur);
    }

    let best = null;
    for (const entry of buckets.values()) {
      if (!best || entry.w > best.w) best = entry;
    }
    if (!best || best.w <= 0) return fallback;

    let r = best.r / best.w;
    let g = best.g / best.w;
    let b = best.b / best.w;

    // Ensure color stays bright enough to glow cleanly on dark cards
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < 95) {
      const boost = 95 / Math.max(20, lum);
      r = Math.min(255, r * boost);
      g = Math.min(255, g * boost);
      b = Math.min(255, b * boost);
    }

    return rgbToHex(r, g, b);
  } catch {
    return fallback;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadImageFile(file, kind = 'img', folder = 'mods') {
  const [w, h] = kind === 'img' ? [240, 240] : [800, 280];
  const blob = await compressToBlob(file, w, h);
  if (!blob) throw new Error('تعذر قراءة ملف الصورة');
  return uploadBlobToStorage(blob, folder, kind);
}

/**
 * Extracts X (Twitter) avatar & banner directly on the user's device / same-origin API,
 * optimizes them, and uploads them immediately to Supabase Storage.
 * Supports mode = 'both' | 'avatar' | 'banner'.
 */
export async function extractAndStoreFromX({
  handle,
  folder = 'requests',
  customImgFile = null,
  customBannerFile = null,
  mode = 'both',
  onProgress,
}) {
  const clean = cleanHandle(handle);
  if (!clean && !customImgFile && !customBannerFile) {
    throw new Error('اكتب يوزر تويتر X أول');
  }

  const wantAvatar = mode !== 'banner';
  const wantBanner = mode !== 'avatar';

  let rawImgUrl = '';
  let rawBannerUrl = '';
  let inlineImgDataUrl = '';
  let inlineBannerDataUrl = '';

  const needRemoteImg = wantAvatar && !customImgFile;
  const needRemoteBanner = wantBanner && !customBannerFile;

  if (clean && (needRemoteImg || needRemoteBanner)) {
    onProgress?.(
      mode === 'banner'
        ? 'جاري استخراج بانر تويتر X...'
        : mode === 'avatar'
          ? 'جاري استخراج لوجو تويتر X...'
          : 'جاري سحب اللوجو والبانر من X...'
    );

    // 1. Primary: same-origin Vercel/Vite API (X official guest GraphQL + fallbacks, ZERO CORS issues)
    try {
      const apiRes = await fetch(
        `/api/extract-x?handle=${encodeURIComponent(clean)}&mode=${encodeURIComponent(mode)}&inline=1`,
        {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(11000),
        }
      );
      if (apiRes.ok) {
        const j = await apiRes.json();
        if (needRemoteImg) {
          if (j.img) rawImgUrl = j.img;
          if (j.imgDataUrl) inlineImgDataUrl = j.imgDataUrl;
        }
        if (needRemoteBanner) {
          if (j.banner) rawBannerUrl = j.banner;
          if (j.bannerDataUrl) inlineBannerDataUrl = j.bannerDataUrl;
        }
      }
    } catch {
      // fallback below
    }

    // 2. Fallback: FxTwitter JSON (if still missing either asset)
    if ((needRemoteImg && !rawImgUrl) || (needRemoteBanner && !rawBannerUrl)) {
      try {
        const fxRes = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(clean)}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        });
        if (fxRes.ok) {
          const fx = await fxRes.json();
          if (needRemoteImg && !rawImgUrl && fx?.user?.avatar_url) {
            rawImgUrl = String(fx.user.avatar_url).replace('_normal.', '_400x400.');
          }
          if (needRemoteBanner && !rawBannerUrl && fx?.user?.banner_url) {
            rawBannerUrl = String(fx.user.banner_url);
          }
        }
      } catch {
        // continue
      }
    }

    // 3. Fallback: optional Supabase Edge Function
    if ((needRemoteImg && !rawImgUrl) || (needRemoteBanner && !rawBannerUrl)) {
      try {
        const fnPromise = supabase.functions.invoke('extract-x-profile', {
          body: { handle: clean },
        });
        const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3800));
        const { data } = await Promise.race([fnPromise, timeoutPromise]);
        if (needRemoteImg && !rawImgUrl && data?.img) rawImgUrl = data.img;
        if (needRemoteBanner && !rawBannerUrl && data?.banner) rawBannerUrl = data.banner;
      } catch {
        // Edge function optional
      }
    }

    // 4. Final fallback for avatar only: unavatar.io
    if (needRemoteImg && !rawImgUrl && !inlineImgDataUrl) {
      try {
        const res = await fetch(`https://unavatar.io/x/${encodeURIComponent(clean)}?json`, {
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const j = await res.json();
          if (j?.url && !String(j.url).includes('fallback')) {
            rawImgUrl = String(j.url).replace('_normal.', '_400x400.');
          }
        }
      } catch {
        rawImgUrl = `https://unavatar.io/x/${encodeURIComponent(clean)}?fallback=false`;
      }
    }
  }

  onProgress?.('جاري حفظ الصور المستخرجة في تخزين Supabase...');

  let imgUrl = '';
  let bannerUrl = '';

  if (wantAvatar) {
    if (customImgFile) {
      imgUrl = await uploadImageFile(customImgFile, 'img', folder);
    } else if (inlineImgDataUrl || rawImgUrl) {
      const imgBlob = await compressToBlob(inlineImgDataUrl || rawImgUrl, 240, 240);
      if (imgBlob) {
        imgUrl = await uploadBlobToStorage(imgBlob, folder, 'x-avatar');
      } else if (rawImgUrl) {
        imgUrl = rawImgUrl;
      }
    }
  }

  if (wantBanner) {
    if (customBannerFile) {
      bannerUrl = await uploadImageFile(customBannerFile, 'banner', folder);
    } else if (inlineBannerDataUrl || rawBannerUrl) {
      let bannerBlob = await compressToBlob(inlineBannerDataUrl || rawBannerUrl, 800, 280);
      if (!bannerBlob && rawBannerUrl && !rawBannerUrl.endsWith('/1500x500')) {
        bannerBlob = await compressToBlob(`${rawBannerUrl}/1500x500`, 800, 280);
      }
      if (!bannerBlob && rawBannerUrl) {
        bannerBlob = await compressToBlob(rawBannerUrl.replace(/\/1500x500$/, ''), 800, 280);
      }
      if (bannerBlob) {
        bannerUrl = await uploadBlobToStorage(bannerBlob, folder, 'x-banner');
      } else if (rawBannerUrl) {
        bannerUrl = rawBannerUrl;
      }
    }
  }

  return {
    imgUrl,
    bannerUrl,
    bannerMissing: wantBanner && !bannerUrl,
    avatarMissing: wantAvatar && !imgUrl,
  };
}
