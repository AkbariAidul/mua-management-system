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
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {ACCOUNTING_NAV.filter((item) => item.href !== "/admin/akuntansi").map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition",
              active ? "bg-ink text-white" : "border border-line bg-white text-ink-2 hover:border-sky hover:bg-sky-soft/40",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
