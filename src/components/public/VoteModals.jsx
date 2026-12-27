import React, { useState } from 'react';
import {
  BRAND_ICONS,
  CATEGORIES,
  cleanHandle,
  EVENT_NAME,
  getModSlug,
  MAX_TWEET_LEN,
  safeHex,
  SITE_URL,
} from '../../lib/constants';
import { AppIcon } from '../AppIcon';
import { FlatTrophy } from '../Trophy3D';
import { ModAvatar } from './Avatar';

export function PopupModal({ icon = 'lock', title, text, confirmText, onConfirm, onClose }) {
  return (
    <div className="ov">
      <div className="box vm en">
        <div className="med">
          <AppIcon name={icon} />
        </div>
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="ft">
          {onConfirm ? (
            <>
              <button type="button" className="go" onClick={onConfirm}>
                {confirmText || 'أكيد، صوّت له'}
              </button>
              <button type="button" className="bk" onClick={onClose}>
                رجوع
              </button>
            </>
          ) : (
            <button type="button" className="go" onClick={onClose}>
              تمام
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function buildTweetText(mod, catIdx) {
  const cat = CATEGORIES[catIdx]?.[0] || '';
  const award = CATEGORIES[catIdx]?.[1] || '';
  const xUser = cleanHandle(mod.x_handle);
  const kickUser = cleanHandle(mod.kick);
  const tag = /^\w{1,15}$/.test(xUser)
    ? '@' + xUser
    : '#' + (kickUser || mod.name).replace(/[^\p{L}\p{M}\p{N}_]+/gu, '_');

  const baseUrl = SITE_URL ? SITE_URL.replace(/\/?$/, '/') : window.location.origin + '/';
  const modUrl = `${baseUrl}m/${encodeURIComponent(getModSlug(mod))}/`;

  const base = `أعطيت صوتي لـ ${tag} لنيل جائزة «${award}» عن فئة «${cat}» في حفل توزيع جوائز صنّاع الترفيه ${EVENT_NAME}. صوّتوا الآن لـ ${tag}`;
  const countChars = (t, url) => [...t].length + (url ? Math.max(0, 23 - url.length) : 0);

  const full = `${base} عبر موقع\n${modUrl}`;
  if (countChars(full, modUrl) <= MAX_TWEET_LEN) {
    return { tag, text: full, count: countChars(full, modUrl), hasLink: true };
  }
  const sliced = [...base].slice(0, MAX_TWEET_LEN).join('');
  return { tag, text: sliced, count: countChars(sliced), hasLink: false };
}

export function ThanksShareModal({ mod, catIdx, onClose }) {
  const [copied, setCopied] = useState(false);
  const tweet = buildTweetText(mod, catIdx);
  const parts = tweet.text.split(tweet.tag);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tweet.text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="ov">
      <div className="box vm ty2 en" role="dialog" aria-modal="true" style={{ '--m': safeHex(mod.color) }}>
        <div className="tk">
          <ModAvatar mod={mod} />
          <span>
            <AppIcon name="ok" />
          </span>
        </div>
        <h2>شكراً على تصويتك!</h2>

        <div className="stub">
          <div className="tr2">
            <FlatTrophy catIdx={catIdx} withLogo={catIdx === 0} />
          </div>
          <p>
            <b>{mod.name}</b>
            <span>{CATEGORIES[catIdx]?.[1]}</span>
            <small>{CATEGORIES[catIdx]?.[0]}</small>
          </p>
        </div>

        <div className="post">
          <div className="msg">
            {parts.map((part, idx) => (
              <React.Fragment key={idx}>
                {part}
                {idx < parts.length - 1 ? <bdi>{tweet.tag}</bdi> : null}
              </React.Fragment>
            ))}
          </div>
          <div className="meter">
            <i style={{ width: `${Math.min(100, (tweet.count / MAX_TWEET_LEN) * 100)}%` }} />
          </div>
          <small>
            {tweet.count} من {MAX_TWEET_LEN} حرف{tweet.hasLink ? '' : '، شلنا الرابط لأن الرسالة طويلة'}
          </small>
        </div>

        <a
          className="xs"
          href={`https://x.com/intent/tweet?text=${encodeURIComponent(tweet.text)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg viewBox="0 0 24 24">
            <path d={BRAND_ICONS.x} />
          </svg>
          انشر على X
        </a>

        <div className="ft">
          <button type="button" className="cp" onClick={copy}>
            {copied ? 'انتسخت ✓' : 'انسخ الرسالة'}
          </button>
          <button type="button" className="bk" onClick={onClose}>
            تمام
          </button>
        </div>
      </div>
    </div>
  );
}
