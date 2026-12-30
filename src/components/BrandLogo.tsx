import Link from "next/link";
import { cn } from "@/lib/utils";

const ADMIN_BRAND_NAME = "RiasFlow";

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
      <img
        src="/images/logo.webp"
        alt=""
        width={480}
        height={320}
        className={cn(
          "w-auto shrink-0 object-contain",
          compact ? "h-10" : "h-11 sm:h-12",
          tone === "light" && "brightness-0 invert",
        )}
      />
      {showSubtitle ? (
        <span
          className={cn(
            "min-w-0 border-l pl-2.5 text-[0.68rem] leading-snug sm:text-xs",
            tone === "light" ? "border-white/20 text-white/60" : "border-line text-muted",
          )}
        >
          {subtitle}
        </span>
      ) : null}
    </Link>
  );
}
