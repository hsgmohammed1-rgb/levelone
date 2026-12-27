import React from 'react';
import { BRAND_ICONS, UI_ICONS } from '../lib/constants';

export function AppIcon({ name, className = '' }) {
  if (BRAND_ICONS[name]) {
    return (
      <svg className={`ik br ${name} ${className}`} viewBox="0 0 24 24" aria-hidden="true">
        <path d={BRAND_ICONS[name]} />
      </svg>
    );
  }
  return (
    <svg className={`ik ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={UI_ICONS[name] || UI_ICONS.ok} />
    </svg>
  );
}
