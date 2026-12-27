import React from 'react';
import { BRAND_ICONS, getModSlug, safeHex, socialLink } from '../../lib/constants';
import { AppIcon } from '../AppIcon';
import { ModAvatar, ModBanner } from './Avatar';

export function ModCard({ mod, catIdx, pickedModName, onVote, onOpenProfile, onCopyDiscord }) {
  const isSelected = pickedModName === mod.name;
  const isUsed = Boolean(pickedModName) && !isSelected;
  const slug = getModSlug(mod);

  const handleCardClick = (e) => {
    if (e.target.closest('a, button')) return;
    onOpenProfile(slug);
  };

  return (
    <article
      className={`mc ${isSelected ? 'on' : isUsed ? 'used' : ''}`}
      style={{ '--m': safeHex(mod.color) }}
      onClick={handleCardClick}
    >
      <div className="in">
        <ModBanner mod={mod} />
        <ModAvatar mod={mod} />
        <h3>
          <a
            className="pl"
            href={`#mod/${encodeURIComponent(slug)}`}
            onClick={(e) => {
              e.preventDefault();
              onOpenProfile(slug);
            }}
          >
            {mod.name}
          </a>
        </h3>
        <a
          className="see"
          href={`#mod/${encodeURIComponent(slug)}`}
          onClick={(e) => {
            e.preventDefault();
            onOpenProfile(slug);
          }}
        >
          <AppIcon name="name" />
          صفحة المود
        </a>

        <div className="so">
          {['kick', 'x', 'discord'].map((net) => {
            const val = net === 'x' ? mod.x_handle : mod[net];
            const svg = (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={BRAND_ICONS[net]} />
              </svg>
            );
            if (net === 'discord' && val && !/^https?:/i.test(val)) {
              return (
                <button
                  key={net}
                  type="button"
                  className="discord"
                  title={`انسخ اليوزر: ${val}`}
                  onClick={() => onCopyDiscord(val)}
                >
                  {svg}
                </button>
              );
            }
            if (val) {
              return (
                <a
                  key={net}
                  className={net}
                  href={socialLink(net, val)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${net} ${mod.name}`}
                >
                  {svg}
                </a>
              );
            }
            if (net === 'kick') {
              return (
                <span key={net} className="kick off" title="ما انضاف رابط كيك">
                  {svg}
                </span>
              );
            }
            return null;
          })}
        </div>

        <button
          type="button"
          className="vb"
          aria-pressed={isSelected}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            onVote(catIdx, mod, rect);
          }}
        >
          {isSelected ? (
            '✓ صوتك هنا، انشره على X'
          ) : pickedModName ? (
            <>
              <AppIcon name="lock" />
              صوّتت لغيره
            </>
          ) : (
            'صوّت له'
          )}
        </button>
      </div>
    </article>
  );
}
