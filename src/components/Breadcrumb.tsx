import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumb({
  items,
  className,
  separator = "chevron",
}: {
  items: BreadcrumbItem[];
  className?: string;
  separator?: "chevron" | "slash";
}) {
  return (
    <nav aria-label="Breadcrumb" className={cn("min-w-0", className)}>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted sm:text-sm">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="inline-flex min-w-0 items-center gap-1.5">
              {index > 0 ? (
                separator === "slash" ? (
                  <span className="shrink-0 text-line-strong" aria-hidden>
                    /
                  </span>
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-line-strong" aria-hidden />
                )
              ) : null}
              {current || !item.href ? (
                <span aria-current={current ? "page" : undefined} className="font-medium text-ink">
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="rounded-sm font-medium text-muted transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
