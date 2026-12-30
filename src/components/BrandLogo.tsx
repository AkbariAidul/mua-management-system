import Link from "next/link";
import { cn } from "@/lib/utils";

const ADMIN_BRAND_NAME = "Aliyya Beauty";

export function BrandMark({
  tone = "dark",
  className,
}: {
  tone?: "dark" | "light";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-[0.95rem]",
        tone === "light"
          ? "bg-white text-brand"
          : "bg-gradient-to-br from-brand to-[#56140f] text-white shadow-[0_8px_18px_rgba(122,36,27,0.28)]",
        className,
      )}
    >
      <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none">
        <path
          d="M10.6 29 18.4 10.6c.4-.9 1.7-.9 2.1 0L28.3 29"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M14.9 22.4h10.2" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
        <path
          d="M29.2 7.4c.25 1.75 1.15 2.65 2.9 2.9-1.75.25-2.65 1.15-2.9 2.9-.25-1.75-1.15-2.65-2.9-2.9 1.75-.25 2.65-1.15 2.9-2.9Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

export function BrandLogo({
  name = ADMIN_BRAND_NAME,
  subtitle = "Makeup artist di Banjarmasin",
  href = "/",
  tone = "dark",
  compact = false,
  showSubtitle = true,
  className,
}: {
  name?: string;
  subtitle?: string;
  href?: string;
  tone?: "dark" | "light";
  compact?: boolean;
  showSubtitle?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex min-w-0 shrink-0 items-center gap-2.5", className)}
      aria-label={`${name} — Beranda`}
    >
      <BrandMark tone={tone} />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "truncate font-display font-semibold leading-none tracking-[-0.02em]",
            compact ? "text-[1rem]" : "text-[1.08rem]",
            tone === "light" ? "text-white" : "text-ink",
          )}
        >
          {name}
        </span>
        {showSubtitle ? (
          <span
            className={cn(
              "mt-1 truncate text-[0.68rem] sm:text-xs",
              tone === "light" ? "text-white/60" : "text-muted",
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
