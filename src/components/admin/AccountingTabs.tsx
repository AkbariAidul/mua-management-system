"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ACCOUNTING_NAV } from "./nav";
import { cn } from "@/lib/utils";

function normalize(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

export function AccountingTabs() {
  const pathname = normalize(usePathname() || "");
  return (
    <div className="no-scrollbar -mx-1 flex gap-5 overflow-x-auto border-b border-line px-1">
      {ACCOUNTING_NAV.filter((item) => item.href !== "/admin/akuntansi").map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "-mb-px shrink-0 border-b-2 pb-2 text-xs font-medium whitespace-nowrap transition-colors",
              active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
