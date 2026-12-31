"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarRange, ChevronRight, Download, type LucideIcon } from "lucide-react";
import { Button, Card, Input } from "@/components/ui";
import { currentPeriod } from "@/lib/accounting";
import { periodBounds, previousPeriod, todayDateKey } from "@/lib/time";
import { cn, downloadCsv } from "@/lib/utils";

export interface DateRange {
  from: string;
  to: string;
}

export function monthRange(period: string = currentPeriod()): DateRange {
  return periodBounds(period);
}

export function lastMonthRange(): DateRange {
  return monthRange(previousPeriod(currentPeriod()));
}

export function yearRange(dateKey: string = todayDateKey()): DateRange {
  return { from: `${dateKey.slice(0, 4)}-01-01`, to: `${dateKey.slice(0, 4)}-12-31` };
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "sky",
  href,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "sky" | "sun" | "mint" | "rose" | "ink";
  href?: string;
  className?: string;
}) {
  const tones: Record<string, string> = {
    sky: "bg-brand-soft text-brand-deep",
    sun: "bg-ochre-soft text-ochre",
    mint: "bg-moss-soft text-moss",
    rose: "bg-danger-soft text-danger",
    ink: "bg-paper text-ink",
  };
  const inner = (
    <Card className={cn("h-full p-4 transition-all sm:p-5", href && "hover:-translate-y-0.5 hover:border-brand-soft-deep hover:shadow-lift", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">{label}</p>
        {Icon ? (
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", tones[tone])}>
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <p className="mt-3 font-sans text-[1.55rem] leading-none font-semibold tracking-tight text-ink tabular-nums sm:text-[1.7rem]">
        {value}
      </p>
      {hint ? <p className="mt-2 text-xs leading-relaxed text-muted">{hint}</p> : null}
    </Card>
  );
  return href ? (
    <Link href={href} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
}

export function PeriodBar({
  range,
  onChange,
  children,
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
  children?: ReactNode;
}) {
  const thisMonth = monthRange();
  const lastMonth = lastMonthRange();
  const thisYear = yearRange();
  const isSame = (r: DateRange) => r.from === range.from && r.to === range.to;
  const presets: Array<{ label: string; range: DateRange }> = [
    { label: "Bulan ini", range: thisMonth },
    { label: "Bulan lalu", range: lastMonth },
    { label: "Tahun ini", range: thisYear },
  ];
  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
          <CalendarRange className="h-4 w-4 text-brand" />
          Periode
        </span>
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onChange(preset.range)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              isSame(preset.range) ? "bg-brand text-white shadow-[0_6px_16px_rgba(17,120,179,0.22)]" : "border border-line bg-white text-ink-2 hover:border-brand hover:text-brand",
            )}
          >
            {preset.label}
          </button>
        ))}
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            type="date"
            aria-label="Tanggal mulai"
            value={range.from}
            onChange={(e) => e.target.value && onChange({ ...range, from: e.target.value })}
            className="h-9 w-[9.4rem] py-1.5 text-xs"
          />
          <span className="text-xs text-muted">s.d.</span>
          <Input
            type="date"
            aria-label="Tanggal akhir"
            value={range.to}
            onChange={(e) => e.target.value && onChange({ ...range, to: e.target.value })}
            className="h-9 w-[9.4rem] py-1.5 text-xs"
          />
        </div>
        {children ? <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
    </Card>
  );
}

export function CsvButton({
  filename,
  rows,
  label = "Ekspor CSV",
  disabled,
}: {
  filename: string;
  rows: Array<Array<string | number>> | (() => Array<Array<string | number>>);
  label?: string;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={() => downloadCsv(filename, typeof rows === "function" ? rows() : rows)}
    >
      <Download className="h-3.5 w-3.5" />
      {label}
    </Button>
  );
}

export function HintBanner({
  tone = "sky",
  children,
  className,
}: {
  tone?: "sky" | "sun" | "mint" | "rose" | "neutral";
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    sky: "border-line bg-paper text-ink-2",
    sun: "border-ochre/25 bg-ochre-soft text-ochre",
    mint: "border-moss/25 bg-moss-soft text-moss",
    rose: "border-danger/25 bg-danger-soft text-danger",
    neutral: "border-line bg-paper text-ink-2",
  };
  return (
    <div className={cn("rounded-lg border px-4 py-3 text-xs leading-relaxed sm:text-[0.8rem]", tones[tone], className)}>
      {children}
    </div>
  );
}

export function SeeAllLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-deep hover:underline">
      {children}
      <ChevronRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export function ReportCard({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="border-b border-line px-5 py-4 sm:px-6">
        <h2 className="font-display text-xl text-ink">{title}</h2>
        {subtitle ? <p className="mt-1 text-xs leading-relaxed text-muted sm:text-sm">{subtitle}</p> : null}
      </div>
      {children}
    </Card>
  );
}

export function TableShell({
  children,
  minWidth = "min-w-[48rem]",
  className,
}: {
  children: ReactNode;
  minWidth?: string;
  className?: string;
}) {
  return (
    <div className={cn("table-shell", className)}>
      <div className="table-scroll">
        <table className={cn("data-table", minWidth)}>{children}</table>
      </div>
    </div>
  );
}

export function ReportTableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-x-auto", className)}>{children}</div>;
}
