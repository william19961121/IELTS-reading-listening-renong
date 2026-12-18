import React from "react";

/**
 * Cozy pastel winter cottage illustration placed gently above the filter bar,
 * inspired by warm stationery aesthetics.
 */
export function CozyCottageIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="cottageGlow" cx="50%" cy="60%" r="50%">
          <stop offset="0%" stopColor="#fde6b8" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#faf8f5" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="roofGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#f3eef5" />
          <stop offset="100%" stopColor="#d9cedf" />
        </linearGradient>
        <linearGradient id="wallGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#efe7e0" />
          <stop offset="100%" stopColor="#dfd3ca" />
        </linearGradient>
      </defs>

      {/* Soft ambient aura */}
      <ellipse cx="110" cy="86" rx="88" ry="20" fill="url(#cottageGlow)" />

      {/* Left & right snow-dusted pines */}
      <g opacity="0.88">
        <path d="M46 96 L58 60 L70 96 Z" fill="#cfc7d5" />
        <path d="M49 82 L58 55 L67 82 Z" fill="#dcd5e2" />
        <path d="M53 68 L58 52 L63 68 Z" fill="#f3eff6" />

        <path d="M32 96 L41 72 L50 96 Z" fill="#dfd9e4" />
        <path d="M35 84 L41 68 L47 84 Z" fill="#f1edf4" />

        <path d="M154 96 L166 64 L178 96 Z" fill="#cfc7d5" />
        <path d="M158 81 L166 58 L174 81 Z" fill="#e0d9e6" />
        <path d="M161 68 L166 54 L171 68 Z" fill="#f5f2f8" />
      </g>

      {/* Chimney & gentle smoke */}
      <rect x="78" y="25" width="14" height="24" rx="2" fill="#c7bac6" />
      <rect x="76" y="22" width="18" height="5" rx="2.5" fill="#f5f1f7" />
      <path
        d="M85 18 C85 12, 92 12, 91 7 C90 4, 86 3, 88 1"
        stroke="#d8cfd9"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Cottage main walls */}
      <rect x="68" y="54" width="84" height="44" rx="4" fill="url(#wallGrad)" stroke="#c7b8c0" strokeWidth="1.2" />

      {/* Roof with snow cap */}
      <path
        d="M56 58 L110 22 L164 58 L156 62 L110 31 L64 62 Z"
        fill="#a9939e"
      />
      <path
        d="M55 57 Q82 37 110 20 Q138 37 165 57 Q157 61 151 57 Q131 44 110 29 Q89 44 69 57 Q63 61 55 57 Z"
        fill="url(#roofGrad)"
        stroke="#c9bed2"
        strokeWidth="1"
      />

      {/* Warm glowing window */}
      <rect x="78" y="64" width="32" height="24" rx="3" fill="#fbe2a8" stroke="#a68d98" strokeWidth="1.5" />
      <line x1="94" y1="64" x2="94" y2="88" stroke="#a68d98" strokeWidth="1.3" />
      <line x1="78" y1="76" x2="110" y2="76" stroke="#a68d98" strokeWidth="1.3" />
      {/* Window sill snow */}
      <rect x="76" y="87" width="36" height="4" rx="2" fill="#f6f3f8" />

      {/* Cozy arched door with wreath */}
      <path
        d="M120 98 V70 C120 65 138 65 138 70 V98 Z"
        fill="#b89da7"
        stroke="#8d7480"
        strokeWidth="1.4"
      />
      <circle cx="129" cy="79" r="5" fill="none" stroke="#85947a" strokeWidth="2.2" />
      <circle cx="129" cy="74" r="1.3" fill="#c76e74" />
      <circle cx="134" cy="84" r="1.2" fill="#fbe2a8" />

      {/* Attic tiny warm window */}
      <circle cx="110" cy="44" r="5.5" fill="#fde3a7" stroke="#9e8792" strokeWidth="1.3" />

      {/* Ground snow line */}
      <path
        d="M22 98 Q65 93 110 97 Q155 101 198 96"
        stroke="#dfd7e2"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

/**
 * Warm subtle fairy-light garland for the top-right corner of the SELECTION card.
 */
export function WarmFairyLightsDecoration({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="bulbGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f9d89c" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#f7cc83" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#f7cc83" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M4 2 Q52 24 108 12 Q146 4 178 16"
        stroke="#c9bfc9"
        strokeWidth="1.1"
        fill="none"
      />
      {/* Bulb 1 */}
      <circle cx="34" cy="14" r="10" fill="url(#bulbGlow)" />
      <circle cx="34" cy="14" r="3" fill="#f5c97a" stroke="#d5a659" strokeWidth="0.8" />
      {/* Bulb 2 */}
      <circle cx="76" cy="18" r="11" fill="url(#bulbGlow)" />
      <circle cx="76" cy="18" r="3.2" fill="#f7d38d" stroke="#d5a659" strokeWidth="0.8" />
      {/* Bulb 3 */}
      <circle cx="122" cy="10" r="9" fill="url(#bulbGlow)" />
      <circle cx="122" cy="10" r="2.8" fill="#f5c97a" stroke="#d5a659" strokeWidth="0.8" />
      {/* Bulb 4 */}
      <circle cx="158" cy="13" r="10" fill="url(#bulbGlow)" />
      <circle cx="158" cy="13" r="3" fill="#f7d38d" stroke="#d5a659" strokeWidth="0.8" />
    </svg>
  );
}
