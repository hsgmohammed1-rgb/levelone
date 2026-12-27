import React from 'react';

export function CurtainWipe({ triggerId }) {
  return (
    <div id="cur" className={triggerId > 0 ? 'go' : ''} key={triggerId}>
      {[...Array(8)].map((_, i) => (
        <b key={i} style={{ '--i': i }} />
      ))}
    </div>
  );
}
