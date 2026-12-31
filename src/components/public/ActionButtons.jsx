import React from 'react';

export function ActionButtons({ onPrev, onNext, onReveal, isOver = false }) {
  return (
    <div className="acts">
      <button id="prev" className="act nv" type="button" onClick={onPrev}>
        <svg viewBox="0 0 224 80" aria-hidden="true">
          <defs>
            <linearGradient id="prevg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff6b8" />
              <stop offset="0.35" stopColor="#ffc52e" />
              <stop offset="0.62" stopColor="#b86a00" />
              <stop offset="0.82" stopColor="#ffd451" />
              <stop offset="1" stopColor="#8a4600" />
            </linearGradient>
            <linearGradient id="prevf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5a2408" />
              <stop offset="0.5" stopColor="#2a0e04" />
              <stop offset="1" stopColor="#7a2e06" />
            </linearGradient>
          </defs>
          <g>
            <path d="M10 8H168L214 38L168 68H10L32 38Z" transform="translate(0 7)" fill="#4a1d00" stroke="#150600" strokeWidth="3" strokeLinejoin="round" />
            <g className="face">
              <path d="M10 8H168L214 38L168 68H10L32 38Z" fill="url(#prevg)" stroke="#150600" strokeWidth="3" strokeLinejoin="round" />
              <path d="M20 14H165L201 38L165 62H20L38 38Z" fill="#150600" />
              <path d="M26 18H163L193 38L163 58H26L42 38Z" fill="url(#prevf)" stroke="#ffb22e" strokeWidth="1.4" />
              <path d="M28 20H161L173 28H36Z" fill="#fff" opacity=".13" />
              <g fill="none" stroke="#ffd451" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                <path className="ch" d="M160 29l10 9-10 9" />
                <path className="ch c2" d="M172 29l10 9-10 9" />
              </g>
              <path className="tw" d="M26 7Q26 14 33 14Q26 14 26 21Q26 14 19 14Q26 14 26 7Z" fill="#fff" />
            </g>
          </g>
        </svg>
        <span>السابق</span>
      </button>

      <button id="next" className="act nv" type="button" onClick={onNext}>
        <svg viewBox="0 0 224 80" aria-hidden="true">
          <defs>
            <linearGradient id="nextg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff6b8" />
              <stop offset="0.35" stopColor="#ffc52e" />
              <stop offset="0.62" stopColor="#b86a00" />
              <stop offset="0.82" stopColor="#ffd451" />
              <stop offset="1" stopColor="#8a4600" />
            </linearGradient>
            <linearGradient id="nextf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5a2408" />
              <stop offset="0.5" stopColor="#2a0e04" />
              <stop offset="1" stopColor="#7a2e06" />
            </linearGradient>
          </defs>
          <g transform="matrix(-1 0 0 1 224 0)">
            <path d="M10 8H168L214 38L168 68H10L32 38Z" transform="translate(0 7)" fill="#4a1d00" stroke="#150600" strokeWidth="3" strokeLinejoin="round" />
            <g className="face">
              <path d="M10 8H168L214 38L168 68H10L32 38Z" fill="url(#nextg)" stroke="#150600" strokeWidth="3" strokeLinejoin="round" />
              <path d="M20 14H165L201 38L165 62H20L38 38Z" fill="#150600" />
              <path d="M26 18H163L193 38L163 58H26L42 38Z" fill="url(#nextf)" stroke="#ffb22e" strokeWidth="1.4" />
              <path d="M28 20H161L173 28H36Z" fill="#fff" opacity=".13" />
              <g fill="none" stroke="#ffd451" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                <path className="ch" d="M160 29l10 9-10 9" />
                <path className="ch c2" d="M172 29l10 9-10 9" />
              </g>
              <path className="tw" d="M26 7Q26 14 33 14Q26 14 26 21Q26 14 19 14Q26 14 26 7Z" fill="#fff" />
            </g>
          </g>
        </svg>
        <span>التالي</span>
      </button>

      <button id="rev" className="act big" type="button" onClick={onReveal}>
        <svg viewBox="0 0 400 112" aria-hidden="true">
          <defs>
            <linearGradient id="revg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff6b8" />
              <stop offset="0.35" stopColor="#ffc52e" />
              <stop offset="0.62" stopColor="#b86a00" />
              <stop offset="0.82" stopColor="#ffd451" />
              <stop offset="1" stopColor="#8a4600" />
            </linearGradient>
            <linearGradient id="revf" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e0304f" />
              <stop offset="0.5" stopColor="#98102f" />
              <stop offset="1" stopColor="#500416" />
            </linearGradient>
            <clipPath id="revc">
              <path d="M54 31H346L372 58L346 85H54L28 58Z" />
            </clipPath>
          </defs>
          <path d="M44 20H146L168 8H232L254 20H356L394 58L356 96H44L6 58Z" transform="translate(0 9)" fill="#4a1d00" stroke="#150600" strokeWidth="3" strokeLinejoin="round" />
          <g className="face">
            <path d="M40 26L4 14L20 34L0 30L22 50Z" fill="url(#revg)" stroke="#150600" strokeWidth="2.5" strokeLinejoin="round" />
            <g transform="matrix(-1 0 0 1 400 0)"><path d="M40 26L4 14L20 34L0 30L22 50Z" fill="url(#revg)" stroke="#150600" strokeWidth="2.5" strokeLinejoin="round" /></g>
            <g transform="matrix(1 0 0 -1 0 116)"><path d="M40 26L4 14L20 34L0 30L22 50Z" fill="url(#revg)" stroke="#150600" strokeWidth="2.5" strokeLinejoin="round" /></g>
            <g transform="matrix(-1 0 0 -1 400 116)"><path d="M40 26L4 14L20 34L0 30L22 50Z" fill="url(#revg)" stroke="#150600" strokeWidth="2.5" strokeLinejoin="round" /></g>
            <path d="M44 20H146L168 8H232L254 20H356L394 58L356 96H44L6 58Z" fill="url(#revg)" stroke="#150600" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M50 27H150L170 16H230L250 27H351L382 58L351 89H50L18 58Z" fill="#150600" />
            <path d="M54 31H346L372 58L346 85H54L28 58Z" fill="url(#revf)" stroke="#ffe27a" strokeWidth="1.6" />
            <g clipPath="url(#revc)">
              <path d="M28 31H372V52Q200 66 28 52Z" fill="#fff" opacity=".18" />
              <path className="sw" d="M-60 20h38l-30 80h-38z" fill="#fff" opacity=".55" />
            </g>
            <path d="M200 4L216 19L200 34L184 19Z" fill="url(#revg)" stroke="#150600" strokeWidth="3" />
            <path d="M200 10L209 19L200 28L191 19Z" fill="#ff3d5e" />
            <path d="M200 10L209 19H191Z" fill="#ff9aab" />
            <circle cx="326" cy="58" r="20" fill="#150600" />
            <circle cx="326" cy="58" r="17" fill="url(#revg)" />
            <g transform="translate(326 58)">
              <g className="fly">
                <path d="M-11 7L-12 -7L-5 -1L0 -10L5 -1L12 -7L11 7Z" fill="#2a0f00" />
                <rect x="-11" y="8" width="22" height="3.5" fill="#2a0f00" />
              </g>
            </g>
            <g fill="url(#revg)" stroke="#150600" strokeWidth="1.5"><path d="M74 50l8 8-8 8-8-8z" /></g>
            <path className="tw" d="M58 21Q58 30 67 30Q58 30 58 39Q58 30 49 30Q58 30 58 21Z" fill="#fff" />
            <path className="tw t2" d="M346 79Q346 86 353 86Q346 86 346 93Q346 86 339 86Q346 86 346 79Z" fill="#fff" />
          </g>
        </svg>
        <span>{isOver ? 'إعادة عرض الحفل' : 'إعلان الفائزين'}</span>
      </button>
    </div>
  );
}
