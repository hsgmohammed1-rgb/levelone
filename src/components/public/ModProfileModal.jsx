import React, { useEffect, useRef, useState } from 'react';
import {
  BRAND_ICONS,
  CATEGORIES,
  getModSlug,
  safeHex,
  SITE_URL,
  socialLink,
} from '../../lib/constants';
import { findThroneLeaderBySlug, THRONE_LEADERS } from '../../lib/thronesData';
import { AppIcon } from '../AppIcon';
import { FlatTrophy } from '../Trophy3D';
import { ModAvatar, ModBanner } from './Avatar';

export function ModProfileModal({
  slugKey,
  mods,
  loadingMods,
  picks,
  isVotingClosed,
  isOver,
  publicWinners,
  onVote,
  onClose,
  onNavigateMod,
}) {
  const [note, setNote] = useState('');
  const pfRef = useRef(null);

  const normalizedKey = String(slugKey || '').trim().replace(/\/+$/, '').toLowerCase();
  const throneLeader = findThroneLeaderBySlug(normalizedKey);
  const dbThroneMod = throneLeader
    ? mods.find(
        (x) =>
          !x.is_hidden &&
          (getModSlug(x).toLowerCase() === throneLeader.slug ||
            String(x.name || '').trim().toLowerCase() === throneLeader.name.toLowerCase())
      )
    : null;
  const mod = throneLeader
    ? {
        ...throneLeader,
        ...(dbThroneMod || {}),
        color: throneLeader.color,
        img_url: dbThroneMod?.img_url || throneLeader.img_url,
        banner_url: dbThroneMod?.banner_url || throneLeader.banner_url,
        kick: dbThroneMod?.kick || throneLeader.kick,
        x_handle: dbThroneMod?.x_handle || throneLeader.x_handle,
        isThroneLeader: true,
        roleTitle: throneLeader.roleTitle,
        bio: throneLeader.bio,
      }
    : mods.find(
        (x) =>
          !x.is_hidden &&
          (getModSlug(x).toLowerCase() === normalizedKey ||
            String(x.name).trim().replace(/\s+/g, '_').toLowerCase() === normalizedKey ||
            String(x.name).trim().toLowerCase() === normalizedKey)
      );

  useEffect(() => {
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    if (pfRef.current) pfRef.current.scrollTop = 0;
    if (mod) document.title = `${mod.name} | Level One`;
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      document.title = isOver ? 'ذكرى حفل جوائز مودات لفل ون 2026 🏆' : 'حفل جوائز مودات لفل ون 2026';
    };
  }, [mod, isOver]);

  if (!mod && loadingMods && !throneLeader) {
    return (
      <div id="pf" style={{ '--m': '#ff6a13' }}>
        <div className="nf">
          <h2>جاري فتح صفحة المود...</h2>
        </div>
      </div>
    );
  }

  if (!mod) {
    return (
      <div id="pf" style={{ '--m': '#ff6a13' }}>
        <div className="nf">
          <h2>ما لقينا هالمود</h2>
          <button type="button" onClick={onClose}>
            {isVotingClosed ? 'رجوع للأرشيف' : 'رجوع للتصويت'}
          </button>
        </div>
      </div>
    );
  }

  const isThrone = Boolean(mod.isThroneLeader);
  const slug = getModSlug(mod);
  const baseUrl = SITE_URL ? SITE_URL.replace(/\/?$/, '/') : window.location.origin + '/';
  const shareUrl = `${baseUrl}m/${encodeURIComponent(slug)}`;
  const mine = CATEGORIES.map((_, i) => i).filter((i) => (mod.categories || []).includes(i));

  const winCats = isOver && !isThrone
    ? publicWinners.filter((w) => w.mod_id === mod.id || w.mod_name === mod.name).map((w) => w.category_id)
    : [];
  const totalWonPts = isOver && !isThrone
    ? publicWinners
        .filter((w) => w.mod_id === mod.id || w.mod_name === mod.name)
        .reduce((acc, w) => acc + Number(w.total_points || 0), 0)
    : 0;

  const tweetText = isThrone
    ? `${mod.name} — قائد ما وراء الكواليس في Level One 👑`
    : isOver
      ? `ذكرى حفل جوائز مودات Level One 2026 — ${mod.name} 🏆`
      : `صوّتوا لـ ${mod.name} في حفل جوائز مودات Level One 🏆`;
  const tweetShareUrl =
    'https://twitter.com/intent/tweet?text=' +
    encodeURIComponent(tweetText) +
    '&url=' +
    encodeURIComponent(shareUrl);

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setNote('انتسخ ✓');
    } catch {
      setNote('انسخ يدوياً: ' + text);
    }
  };

  return (
    <div id="pf" ref={pfRef} style={{ '--m': safeHex(mod.color) }}>
      <div className="pf-w en">
        <button className="pf-back" type="button" onClick={onClose}>
          → رجوع
        </button>

        <ModBanner mod={mod} className="pf-cover" />

        <div className="pf-card">
          <div className="pf-ring">
            <ModAvatar mod={mod} />
          </div>
          <h1>{mod.name}</h1>
          <p className="pf-role">
            {isThrone
              ? mod.roleTitle
              : `مود Level One${mod.kick && !/^http/.test(mod.kick) ? ` · @${mod.kick}` : ''}`}
          </p>
          {isThrone && mod.bio ? <p className="pf-throne-bio">{mod.bio}</p> : null}

          <div className="so">
            {['kick', 'x', 'discord'].map((net) => {
              const val = net === 'x' ? mod.x_handle : mod[net];
              if (!val) return null;
              const svg = (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={BRAND_ICONS[net]} />
                </svg>
              );
              if (net === 'discord' && !/^http/.test(val)) {
                return (
                  <button
                    key={net}
                    type="button"
                    className={net}
                    aria-label="Discord"
                    onClick={() => copyText(val)}
                  >
                    {svg}
                  </button>
                );
              }
              return (
                <a
                  key={net}
                  className={net}
                  href={socialLink(net, val)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={net}
                >
                  {svg}
                </a>
              );
            })}
          </div>

          <div className="pf-act">
            <button type="button" onClick={() => copyText(shareUrl)}>
              <AppIcon name="link" />
              انسخ الرابط
            </button>
            <a href={tweetShareUrl} target="_blank" rel="noopener noreferrer">
              <svg viewBox="0 0 24 24">
                <path d={BRAND_ICONS.x} />
              </svg>
              انشر
            </a>
          </div>
          <p className="pf-note" role="status">
            {note}
          </p>
        </div>

        {isThrone ? (
          <>
            <h2>👑 العرش الملكي · ما وراء الكواليس</h2>
            <div className="pf-aw">
              {(() => {
                const catIdx = 5;
                const isSelected = picks[catIdx] === mod.name;
                const isUsed = Boolean(picks[catIdx]) && !isSelected;
                const canVoteHere = typeof mod.id === 'number';
                return (
                  <div
                    className={`pf-a throne-honor ${isSelected ? 'picked' : ''}`}
                  >
                    <em className="pf-throne-badge">
                      {isSelected ? '✓ اختيارك في ورا الكواليس' : '👑 تكريم وراء الكواليس'}
                    </em>
                    <FlatTrophy catIdx={5} withLogo={false} />
                    <h4>{CATEGORIES[5][0]}</h4>
                    <small>{CATEGORIES[5][1]} — صفحة خاصة مرفوعة لقسم الكواليس فقط</small>
                    <div className="pf-throne-actions">
                      {canVoteHere && (!isVotingClosed || isSelected) ? (
                        <button
                          type="button"
                          className={isSelected ? 'on' : isUsed ? 'used' : 'on'}
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            onVote(catIdx, mod, rect);
                          }}
                        >
                          {isSelected ? (
                            '✓ انشر تصويتك على X'
                          ) : isUsed ? (
                            <>
                              <AppIcon name="lock" />
                              صوّتت لغيره
                            </>
                          ) : (
                            'صوّت له'
                          )}
                        </button>
                      ) : null}
                      <button type="button" className="pf-throne-back" onClick={onClose}>
                        ← العودة لقسم ورا الكواليس
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <h3>قادة ونجوم ورا الكواليس</h3>
            <div className="pf-others">
              {THRONE_LEADERS.filter((t) => t.slug !== slug).map((partner) => (
                <a
                  key={partner.id}
                  href={`#mod/${encodeURIComponent(partner.slug)}`}
                  style={{ '--m': safeHex(partner.color) }}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateMod(partner.slug);
                  }}
                >
                  <ModAvatar mod={partner} />
                  <span>👑 {partner.name}</span>
                </a>
              ))}
              {mods
                .filter(
                  (x) =>
                    !x.is_hidden &&
                    (x.categories || []).includes(5) &&
                    !findThroneLeaderBySlug(getModSlug(x)) &&
                    !findThroneLeaderBySlug(x.name)
                )
                .map((other) => {
                  const os = getModSlug(other);
                  return (
                    <a
                      key={other.id}
                      href={`#mod/${encodeURIComponent(os)}`}
                      style={{ '--m': safeHex(other.color) }}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigateMod(os);
                      }}
                    >
                      <ModAvatar mod={other} />
                      <span>{other.name}</span>
                    </a>
                  );
                })}
            </div>
          </>
        ) : (
          <>
            <h2>
              {mine.length === 1
                ? 'مرشح لجائزة'
                : mine.length === 2
                  ? 'مرشح لجائزتين'
                  : `مرشح لـ ${mine.length} جوائز`}
            </h2>

            <div className="pf-aw">
              {mine.length ? (
                mine.map((catIdx, idx) => {
                  const isSelected = picks[catIdx] === mod.name;
                  const isUsed = Boolean(picks[catIdx]) && !isSelected;
                  const isWon = winCats.includes(catIdx);
                  return (
                    <div
                      key={catIdx}
                      className={`pf-a ${isWon ? 'won' : ''} ${isSelected ? 'picked' : ''}`}
                      style={{ animationDelay: `${idx * 0.12}s` }}
                    >
                      {isWon ? <em>👑 فاز</em> : isSelected ? <em className="pf-voted-badge">✓ اختيارك</em> : null}
                      <FlatTrophy catIdx={catIdx} withLogo={catIdx === 0} />
                      <h4>{CATEGORIES[catIdx][0]}</h4>
                      <small>{CATEGORIES[catIdx][1]}</small>
                      {!isVotingClosed ? (
                        <button
                          type="button"
                          className={isSelected ? 'on' : isUsed ? 'used' : ''}
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            onVote(catIdx, mod, rect);
                          }}
                        >
                          {isSelected ? (
                            '✓ انشر تصويتك على X'
                          ) : isUsed ? (
                            <>
                              <AppIcon name="lock" />
                              صوّتت لغيره
                            </>
                          ) : (
                            'صوّت له'
                          )}
                        </button>
                      ) : isSelected ? (
                        <button
                          type="button"
                          className="on"
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            onVote(catIdx, mod, rect);
                          }}
                        >
                          ✓ انشر تصويتك على X
                        </button>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <p>لسا ما انحددت فئاته</p>
              )}
            </div>

            {isOver && totalWonPts > 0 ? (
              <p className="pf-pts">
                مجموع نقاط الفوز: <b>{totalWonPts}</b>
              </p>
            ) : null}

            <h3>باقي المودات</h3>
            <div className="pf-others">
              {mods
                .filter(
                  (x) =>
                    x.id !== mod.id &&
                    !x.is_hidden &&
                    !findThroneLeaderBySlug(getModSlug(x)) &&
                    !findThroneLeaderBySlug(x.name)
                )
                .map((other) => {
                  const os = getModSlug(other);
                  return (
                    <a
                      key={other.id}
                      href={`#mod/${encodeURIComponent(os)}`}
                      style={{ '--m': safeHex(other.color) }}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigateMod(os);
                      }}
                    >
                      <ModAvatar mod={other} />
                      <span>{other.name}</span>
                    </a>
                  );
                })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
