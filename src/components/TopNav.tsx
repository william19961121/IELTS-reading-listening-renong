"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinLogo } from "./LinLogo";

export function TopNav() {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "题库大厅" },
    { href: "/mistakes", label: "错题本" },
    { href: "/history", label: "刷题记录" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#eae4de] bg-[#ffffff]/95 backdrop-blur">
      <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6">
        {/* Left Wordmark */}
        <Link href="/" className="justify-self-start group inline-flex items-center gap-2.5">
          <LinLogo className="h-8 w-8 shrink-0 rounded-[8px] drop-shadow-[0_2px_4px_rgba(63,51,76,0.22)] transition group-hover:scale-[1.03]" />
          <div className="text-[17px] font-semibold tracking-[0.04em] text-[#3a3144] transition group-hover:text-[#5e506b]">
            IELTS Local Studio
          </div>
        </Link>

        {/* Center Pill Segmented Nav */}
        <nav
          aria-label="主导航"
          className="inline-flex items-center gap-1 rounded-2xl border border-[#ece6e0] bg-[#f4f1ec] p-1"
        >
          {navItems.map(({ href, label }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`rounded-xl px-4 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-white text-[#231d29] shadow-[0_1px_3px_rgba(31,29,36,0.08)]"
                    : "text-[#6e6775] hover:text-[#231d29]"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Right Subtle Status Badge */}
        <div className="hidden justify-self-end sm:flex items-center gap-2">
          <span className="rounded-full border border-[#e5ded8] bg-[#faf8f5] px-3 py-1 text-xs font-medium text-[#6e6775]">
            本地听读题库
          </span>
        </div>
      </div>
    </header>
  );
}
