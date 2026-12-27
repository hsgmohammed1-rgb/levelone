import React from 'react';
import { isValidPicUrl } from '../../lib/constants';

export function ModAvatar({ mod, className = 'av' }) {
  if (isValidPicUrl(mod?.img_url)) {
    return <img className={className} src={mod.img_url} alt={mod.name || ''} loading="lazy" />;
  }
  const initial = [...String(mod?.name || '؟')][0] || '؟';
  return <span className={className}>{initial}</span>;
}

export function ModBanner({ mod, className = 'bn' }) {
  return (
    <div className={className}>
      {isValidPicUrl(mod?.banner_url) ? <img src={mod.banner_url} alt="" loading="lazy" /> : null}
    </div>
  );
}
