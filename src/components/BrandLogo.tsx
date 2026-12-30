import Link from "next/link";
import { cn } from "@/lib/utils";

const ADMIN_BRAND_NAME = "RiasFlow";

export function BrandLogo({
  name = ADMIN_BRAND_NAME,
  subtitle,
  href = "/",
  tone = "dark",
  compact = false,
  className,
}: {
  name?: string;
  subtitle?: string;
  href?: string;
  tone?: "dark" | "light";
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex min-w-0 shrink-0 items-center gap-2.5", className)}
      aria-label={`${name}, kembali ke beranda`}
    >
      <img
        src="/images/logo.webp"
        alt=""
        width={480}
        height={330}
        className={cn(
          "w-auto shrink-0 object-contain",
          compact ? "h-11" : "h-12 sm:h-14",
          tone === "light" && "brightness-0 invert",
        )}
      />
      {subtitle ? (
        <span
          className={cn(
            "min-w-0 border-l pl-2.5 text-[0.7rem] leading-snug sm:text-xs",
            tone === "light" ? "border-white/20 text-white/60" : "border-line text-muted",
          )}
        >
          {subtitle}
        </span>
      ) : null}
    </Link>
  );
}
