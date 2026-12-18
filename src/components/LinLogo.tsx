import React from "react";

export function LinLogo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="linLogoBg" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#695a78" />
          <stop offset="100%" stopColor="#3f334c" />
        </linearGradient>
      </defs>

      {/* Full-bleed rounded square emblem (no outer whitespace or light edge) */}
      <rect x="0" y="0" width="36" height="36" rx="9" fill="url(#linLogoBg)" />

      {/* Geometric "l" */}
      <path
        d="M9.5 11.5V23.1C9.5 24.1 10.1 24.6 11 24.6"
        stroke="#faf8f5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Geometric "i" with warm amber accent dot */}
      <circle cx="15.3" cy="12" r="1.75" fill="#f4ca89" />
      <path
        d="M15.3 16.6V24.6"
        stroke="#faf8f5"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Geometric "n" */}
      <path
        d="M20.3 24.6V16.6M20.3 19.3C20.3 16.4 26.5 16.4 26.5 19.5V24.6"
        stroke="#faf8f5"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
