"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Check as CheckIcon,
  Clock,
  Info,
  MapPin,
  ShieldCheck,
  UserRound,
  Users,
  WalletCards,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { SmartImage } from "@/components/SmartImage";
import { TurnstileWidget, turnstileEnabled } from "@/components/TurnstileWidget";
import { Badge, Button, Card, Field, Input, LoadingBlock, Textarea } from "@/components/ui";
import { BOOKING_LOCATION_LABEL, SLOT_STEP_MINUTES, formatStudioAddress, googleMapsSearchUrl } from "@/lib/booking";
import { addDays, formatDateID, formatDateShort, formatTimeRange, isDateKey, toTimeKey, todayDateKey, weekdayOfDate } from "@/lib/time";
import { formatIDR, waLink } from "@/lib/utils";
import { useBooking } from "./BookingProvider";

export type BookingStepId = 1 | 2 | 3;

export function BookingStep({ step }: { step: BookingStepId }) {
  const router = useRouter();
  const {
    hydrated,
    data,
    loading,
    error,
    today,
    quoteToken,
    quoteService,
    quoteState,
    lockedByQuote,
    allServices,
    selectedServiceId,
    selectedService,
    selectService,
    hours,
    setHours,
    days,
    availLoading,
    availError,
    windowStart,
    setWindowStart,
    dateKey,
    setDateKey,
    slotStart,
    setSlotStart,
    selectedDay,
    selectedSlot,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    notes,
    setNotes,
    locationType,
    setLocationType,
    eventAddress,
    setEventAddress,
    eventMapsUrl,
    setEventMapsUrl,
    peopleCount,
    peopleCountValue,
    setPeopleCount,
    setPaymentOption,
    voucherCode,
    setVoucherCode,
    turnstileToken,
    setTurnstileToken,
    turnstileAttempt,
    submitting,
    submitBooking,
    dpEnabled,
    dpPercent,
    holdMinutes,
    weeklyHours,
    total,
    effectiveOption,
    dueInfo,
    duration,
    hourOptions,
  } = useBooking();

  const quoteResolved = !quoteToken || quoteState === "done" || quoteState === "missing";
  const bootReady =
    hydrated &&
    !(loading && !data) &&
    !(error && !data) &&
    quoteResolved;
  const slotUnavailable =
    step === 3 &&
    Boolean(selectedService) &&
    Boolean(dateKey) &&
    Boolean(slotStart) &&
    !availLoading &&
    !selectedSlot &&
    (Boolean(availError) || days.length > 0);

  useEffect(() => {
    if (!bootReady) return;
    if (quoteToken && quoteState === "missing") return;
    if (step === 2 && !selectedService) {
      router.replace("/booking");
      return;
    }
    if (step === 3) {
      if (!selectedService) {
        router.replace("/booking");
      } else if (!dateKey || !slotStart || slotUnavailable) {
        router.replace("/booking/jadwal");
      }
    }
  }, [bootReady, quoteToken, quoteState, step, selectedService, dateKey, slotStart, slotUnavailable, router]);

  if (!hydrated) return <LoadingBlock label="Menyiapkan halaman booking…" />;
  if (loading && !data) return <LoadingBlock label="Menyiapkan halaman booking…" />;
  if (error && !data) return null;

  if (quoteToken && quoteState === "loading" && !quoteService) {
    return <LoadingBlock label="Membuka penawaran khusus…" />;
  }

  const settings = data?.settings;
  const waNumber = settings?.whatsapp ?? "";
  const brandName = settings?.brandName || "RiasFlow";
  const studioAddress = formatStudioAddress(settings);
  const studioMapsUrl = googleMapsSearchUrl(studioAddress);

  if (quoteToken && quoteState === "missing") {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-6 pb-8 sm:px-6 sm:pt-8">
        <Card className="mt-8 border-danger/25 bg-danger-soft p-6 text-center">
          <p className="font-medium text-ink">Link penawaran tidak ditemukan.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Link khusus ini mungkin sudah tidak aktif atau layanannya dinonaktifkan. Hubungi studio via WhatsApp untuk
            mendapatkan link penawaran terbaru.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <a href={waLink(waNumber, `Halo ${brandName}! Link penawaran khusus saya tidak aktif. Boleh minta link baru?`)} target="_blank" rel="noopener noreferrer">
              <Button variant="primary">
                <WhatsAppIcon className="h-4 w-4" />
                Hubungi via WhatsApp
              </Button>
            </a>
            <Link href="/booking">
              <Button variant="outline">Lihat layanan umum</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (step === 2 && !selectedService) {
    return <LoadingBlock label="Mengarahkan ke pilihan layanan…" />;
  }

  if (step === 3 && (!selectedService || !dateKey || !slotStart)) {
    return <LoadingBlock label="Mengarahkan ke tahap booking…" />;
  }

  if (step === 3 && !selectedSlot) {
    return <LoadingBlock label="Memeriksa ketersediaan jadwal…" />;
  }

  const waMessage = selectedService
    ? `Halo ${brandName}! Saya mau tanya soal booking ${selectedService.name}${selectedSlot && dateKey ? ` pada ${formatDateID(dateKey)} pukul ${toTimeKey(selectedSlot.startAt)} WITA` : ""}.`
    : `Halo ${brandName}! Saya mau tanya soal booking makeup.`;

  const steps: Array<{ id: BookingStepId; label: string; short: string }> = [
    { id: 1, label: "Pilih Layanan", short: "Layanan" },
    { id: 2, label: "Pilih Jadwal", short: "Jadwal" },
    { id: 3, label: "Data & Pembayaran", short: "Bayar" },
  ];
  const rangeStart = windowStart ?? today ?? todayDateKey();
  const windowDays = Array.from({ length: 14 }, (_, i) => addDays(rangeStart, i));
  const totalReady = peopleCountValue !== null;
  const checkingDate = availLoading || (Boolean(dateKey) && !selectedDay && !availError);
  const selectedDateLabel = dateKey
    ? formatDateID(dateKey, { weekday: "long", day: "numeric", month: "long" })
    : "";
  const availabilityStatus = availError
    ? "Ketersediaan tanggal gagal dimuat."
    : checkingDate
      ? "Memeriksa ketersediaan tanggal…"
      : !dateKey
        ? "Pilih tanggal untuk memeriksa jam kosong."
        : !selectedDay || !selectedDay.isOpen
          ? `Studio tutup pada ${selectedDateLabel}.`
          : selectedDay.slots.length === 0
            ? `Tidak ada jam kosong pada ${selectedDateLabel}.`
            : `${selectedDay.slots.length} jam kosong tersedia pada ${selectedDateLabel}.`;
  const availabilityUnavailable =
    !dateKey || !selectedDay || !selectedDay.isOpen || selectedDay.slots.length === 0;
  const availabilityTone = availError
    ? "text-danger"
    : checkingDate
      ? "text-muted"
      : availabilityUnavailable
        ? "text-ochre"
        : "text-moss";
  const availabilityDot = availError
    ? "bg-danger"
    : checkingDate
      ? "animate-pulse bg-brand"
      : availabilityUnavailable
        ? "bg-ochre"
        : "bg-moss";

  const goStep = (next: BookingStepId) => {
    const path = next === 1 ? "/booking" : next === 2 ? "/booking/jadwal" : "/booking/data";
    const query = quoteToken ? `?quote=${encodeURIComponent(quoteToken)}` : "";
    router.push(`${path}${query}`);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-8 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Booking online</p>
          <h1 className="mt-2 font-display text-[2rem] leading-tight tracking-tight text-ink sm:text-4xl">
            Booking jadwal makeup
          </h1>
        </div>
        <Link
          href="/booking/status"
          className="inline-flex items-center rounded-full border border-line-strong bg-white px-4 py-2 text-sm font-semibold text-ink-2 transition-colors hover:border-brand hover:text-brand"
        >
          Sudah booking? Cek status
        </Link>
      </div>

      <>
        {/* Step indicator */}
        <ol className="mt-7 flex items-center gap-2 sm:gap-3">
          {steps.map((s, index) => {
            const state = step === s.id ? "current" : step > s.id ? "done" : "todo";
            return (
              <li key={s.id} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  disabled={state !== "done"}
                  onClick={() => state === "done" && goStep(s.id)}
                  className="flex min-w-0 items-center gap-2 text-left disabled:cursor-default"
                >
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-medium transition ${
                      state === "current"
                        ? "bg-ink text-white"
                        : state === "done"
                          ? "border border-brand-soft-deep bg-brand-soft text-brand-deep"
                          : "border border-line bg-white text-muted"
                    }`}
                  >
                    {state === "done" ? <CheckIcon className="h-4 w-4" strokeWidth={3} /> : s.id}
                  </span>
                  <span
                    className={`truncate text-xs font-medium sm:text-sm ${
                      state === "current" ? "text-ink" : state === "done" ? "text-ink-2" : "text-muted"
                    }`}
                  >
                    <span className="sm:hidden">{s.short}</span>
                    <span className="hidden sm:inline">{s.label}</span>
                  </span>
                </button>
                {index < steps.length - 1 ? (
                  <span className={`h-px flex-1 ${step > s.id ? "bg-brand" : "bg-line"}`} aria-hidden />
                ) : null}
              </li>
            );
          })}
        </ol>

        <div className="mt-7 grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-8">
            <Card className="p-4 sm:p-6 lg:p-7">
              {/* ------------------------------ Step 1 ------------------------------ */}
              {step === 1 ? (
                <div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div>
                      <h2 className="font-display text-2xl text-ink">Mau riasan apa?</h2>
                      <p className="mt-1.5 text-sm text-muted">
                        {lockedByQuote
                          ? "Layanan khusus ini disiapkan berdasarkan kesepakatan via WhatsApp."
                          : "Pilih satu layanan. Harga per orang dan durasi ditampilkan jelas di bawah."}
                      </p>
                    </div>
                    {!lockedByQuote ? <Badge tone="sky" className="self-start">Langkah 1 dari 3</Badge> : <Badge tone="sun" className="self-start">Penawaran khusus</Badge>}
                  </div>

                  {quoteToken && quoteState === "done" ? (
                    <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-ochre/25 bg-ochre-soft px-4 py-3 text-sm text-ochre">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" />
                      Layanan custom ini tidak tampil di katalog publik dan hanya bisa dibooking lewat link penawaran
                      dari studio.
                    </div>
                  ) : null}

                  {allServices.length === 0 ? (
                    <div className="mt-6 rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
                      Belum ada layanan aktif. Silakan hubungi kami via WhatsApp.
                    </div>
                  ) : (
                    <div className="mt-5 grid gap-3">
                      {(lockedByQuote ? allServices.filter((s) => s.id === quoteService?.id) : allServices).map((service) => {
                        const active = selectedServiceId === service.id;
                        return (
                          <button
                            key={service.id}
                            type="button"
                            onClick={() => selectService(service.id)}
                            disabled={lockedByQuote}
                            className={`relative flex items-start gap-3 rounded-xl border p-3 text-left transition-colors sm:gap-4 sm:p-4 ${
                              active
                                ? "border-brand bg-brand-soft/40"
                                : "border-line bg-white hover:border-brand/70 hover:bg-paper"
                            } ${lockedByQuote ? "cursor-default" : ""}`}
                          >
                            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-paper sm:h-20 sm:w-20">
                              <SmartImage src={service.coverUrl} alt={service.name} sizes="80px" className="h-full w-full object-cover" />
                            </div>
                            <div className="min-w-0 flex-1 pr-7">
                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                <span className="text-sm font-medium text-ink sm:text-[0.95rem]">{service.name}</span>
                                <Badge tone="neutral" className="text-xs">{service.category}</Badge>
                              </div>
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{service.description}</p>
                              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-ink">
                                <span>
                                  {formatIDR(service.price)}
                                  <span className="ml-1 text-xs font-medium text-muted">
                                    / {service.mode === "hourly" ? "jam" : "sesi"} per orang
                                  </span>
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                                  <Clock className="h-3 w-3" />
                                  {service.mode === "hourly" ? `min. ${service.minHours} jam` : `${service.durationMinutes} menit`}
                                </span>
                              </p>
                            </div>
                            <span
                              className={`absolute top-3 right-3 grid h-6 w-6 place-items-center rounded-full border-2 transition sm:top-4 sm:right-4 ${
                                active ? "border-brand bg-brand text-white" : "border-line-strong bg-white text-transparent"
                              }`}
                              aria-hidden
                            >
                              <CheckIcon className="h-3.5 w-3.5" strokeWidth={3} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-6 flex justify-end">
                    <Button size="lg" className="w-full sm:w-auto" disabled={!selectedService} onClick={() => goStep(2)}>
                      Lanjut pilih jadwal
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* ------------------------------ Step 2 ------------------------------ */}
              {step === 2 && selectedService ? (
                <div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div>
                      <h2 className="font-display text-2xl text-ink">Pilih tanggal & jam</h2>
                      <p className="mt-1.5 text-sm text-muted">
                        Jam kosong di bawah sudah memperhitungkan booking lain dan jadwal pribadi studio.
                      </p>
                    </div>
                    <Badge tone="sky" className="self-start">Langkah 2 dari 3</Badge>
                  </div>

                  {selectedService.mode === "hourly" ? (
                    <div className="mt-5 rounded-xl border border-line bg-paper p-4">
                      <p className="label">Berapa jam kamu butuh riasan?</p>
                      <div className="flex flex-wrap gap-2">
                        {hourOptions.map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => setHours(h)}
                            className={`rounded-md px-3.5 py-2 text-sm font-medium transition ${
                              hours === h
                                ? "bg-ink text-white"
                                : "border border-line bg-white text-ink-2 hover:border-brand"
                            }`}
                          >
                            {h} jam
                          </button>
                        ))}
                      </div>
                      <p className="mt-2.5 text-xs text-muted">
                        {formatIDR(selectedService.price)} / jam per orang · total {formatIDR(total)} untuk{" "}
                        {hours ?? selectedService.minHours} jam
                        {peopleCountValue ? ` dan ${peopleCountValue} orang` : ""}
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="label mb-0 flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-brand" />
                        Pilih tanggal
                      </p>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={rangeStart <= (today ?? rangeStart)}
                          onClick={() => setWindowStart(addDays(rangeStart, -14))}
                        >
                          <ChevronLeft className="h-4 w-4" />
                          Sebelumnya
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setWindowStart(addDays(rangeStart, 14))}
                        >
                          Berikutnya
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="no-scrollbar -mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pt-1 pb-2">
                      {windowDays.map((d) => {
                        const info = days.find((x) => x.date === d);
                        const openByHours = weeklyHours.find((w) => w.weekday === weekdayOfDate(d))?.isOpen ?? true;
                        const closed = info ? !info.isOpen : !openByHours;
                        const slotCount = info?.slots.length ?? 0;
                        const active = dateKey === d;
                        const [weekday, dayNum, month] = formatDateShort(d).split(" ");
                        const availabilityLabel =
                          !info && availLoading
                            ? "memuat ketersediaan"
                            : closed
                              ? "tutup"
                              : slotCount > 0
                                ? `${slotCount} jam kosong`
                                : "tidak ada jam kosong";
                        return (
                          <button
                            key={d}
                            type="button"
                            disabled={closed || (availLoading && !info)}
                            onClick={() => setDateKey(d)}
                            title={availabilityLabel}
                            aria-label={`${formatDateID(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${availabilityLabel}`}
                            className={`flex w-[4.4rem] shrink-0 flex-col items-center rounded-xl border px-2 py-2.5 transition ${
                              active
                                ? "border-ink bg-ink text-white"
                                : closed
                                  ? "border-line bg-paper text-muted/50"
                                  : "border-line bg-white text-ink hover:border-brand hover:bg-brand-soft/40"
                            }`}
                          >
                            <span className={`text-xs font-medium ${active ? "text-white/60" : "text-muted"}`}>{weekday}</span>
                            <span className="font-display text-xl leading-tight">{dayNum}</span>
                            <span className={`text-xs font-medium ${active ? "text-white/65" : "text-muted"}`}>{month}</span>
                            <span
                              className={`mt-1.5 h-1.5 w-1.5 rounded-full ${
                                closed ? "bg-transparent" : slotCount > 0 ? (active ? "bg-white/70" : "bg-moss") : active ? "bg-white/30" : "bg-line"
                              }`}
                              aria-hidden
                            />
                          </button>
                        );
                      })}
                    </div>
                    <Field
                      label="Atau pilih tanggal lain"
                      hint="Bisa untuk jadwal jauh ke depan. Ketersediaan dicek otomatis setelah tanggal dipilih."
                      className="mt-3 max-w-xs"
                    >
                      <Input
                        type="date"
                        min={today ?? undefined}
                        value={dateKey ?? ""}
                        onChange={(event) => {
                          const next = event.target.value;
                          if (isDateKey(next)) setDateKey(next);
                        }}
                      />
                    </Field>
                    <p className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${availabilityTone}`} aria-live="polite">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${availabilityDot}`} aria-hidden="true" />
                      {availabilityStatus}
                    </p>
                  </div>

                  <div className="mt-5">
                    <p className="label flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-brand" />
                      Jam mulai {dateKey ? `· ${formatDateID(dateKey, { weekday: "long", day: "numeric", month: "long" })}` : ""}
                      <span className="ml-auto text-xs font-medium text-muted normal-case">WITA (UTC+8)</span>
                    </p>

                    {availError ? (
                      <div className="rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
                        {availError}
                      </div>
                    ) : checkingDate ? (
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {Array.from({ length: 8 }, (_, i) => (
                          <div key={i} className="h-14 animate-pulse rounded-xl bg-brand-soft/40" />
                        ))}
                      </div>
                    ) : !selectedDay || !selectedDay.isOpen ? (
                      <div className="rounded-xl border border-line bg-paper px-4 py-6 text-center text-sm text-muted">
                        Tutup pada tanggal ini. Pilih tanggal lain yang tersedia.
                      </div>
                    ) : selectedDay.slots.length === 0 ? (
                      <div className="rounded-xl border border-line bg-paper px-4 py-6 text-center text-sm text-muted">
                        Tidak ada jam kosong di tanggal ini. Coba tanggal lain.
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {selectedDay.slots.map((slot) => {
                          const active = slotStart === slot.startAt;
                          return (
                            <button
                              key={slot.startAt}
                              type="button"
                              onClick={() => setSlotStart(slot.startAt)}
                              className={`rounded-lg border px-2 py-2.5 text-center transition-colors ${
                                active
                                  ? "border-ink bg-ink text-white"
                                  : "border-line bg-white text-ink hover:border-brand hover:bg-brand-soft/40"
                              }`}
                            >
                              <span className="block text-sm font-medium">{slot.label}</span>
                              <span className={`block text-xs font-medium ${active ? "text-white/70" : "text-muted"}`}>
                                s.d. {toTimeKey(slot.endAt)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <p className="mt-3 text-xs leading-relaxed text-muted">
                      Jadwal dimulai setiap {SLOT_STEP_MINUTES} menit. Setiap layanan punya jeda bersih {selectedService.bufferMinutes} menit
                      setelah sesi selesai
                      {duration > 0 ? ` · durasi sesi ${duration} menit` : ""}. Jam yang tampil sudah dipastikan kosong dan dicek
                      ulang saat booking dibuat.
                    </p>
                  </div>

                  <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <Button variant="ghost" className="w-full sm:w-auto" onClick={() => goStep(1)}>
                      <ArrowLeft className="h-4 w-4" />
                      Kembali
                    </Button>
                    <Button size="lg" className="w-full sm:w-auto" disabled={!selectedSlot} onClick={() => goStep(3)}>
                      Isi data diri
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : null}

              {/* ------------------------------ Step 3 ------------------------------ */}
              {step === 3 && selectedService ? (
                <div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div>
                      <h2 className="font-display text-2xl text-ink">Data diri & pembayaran</h2>
                      <p className="mt-1.5 text-sm text-muted">
                        Tidak perlu daftar akun. Nomor WhatsApp dipakai untuk konfirmasi dan link status booking.
                      </p>
                    </div>
                    <Badge tone="sky" className="self-start">Langkah 3 dari 3</Badge>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Field label="Nama lengkap">
                      <Input
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Contoh: Salsabila Zahra"
                        autoComplete="name"
                        maxLength={80}
                        minLength={2}
                        required
                      />
                    </Field>
                    <Field label="Nomor WhatsApp" hint="Aktif untuk konfirmasi. Contoh: 081234567890">
                      <Input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value.replace(/[^\d]/g, ""))}
                        placeholder="0812xxxxxxxx"
                        inputMode="numeric"
                        pattern="(0|62)8[1-9][0-9]{6,11}"
                        autoComplete="tel"
                        minLength={9}
                        maxLength={15}
                      />
                    </Field>
                  </div>
                  <div className="mt-5 rounded-xl border border-line bg-paper p-4">
                    <p className="label mb-0 flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-brand" />
                      Lokasi layanan
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setLocationType("studio")}
                        aria-pressed={locationType === "studio"}
                        className={`rounded-xl border px-4 py-3 text-left transition ${
                          locationType === "studio"
                            ? "border-brand bg-brand-soft/40"
                            : "border-line bg-white hover:border-brand/70"
                        }`}
                      >
                        <span className="block text-sm font-medium text-ink">{BOOKING_LOCATION_LABEL.studio}</span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted">
                          Klien datang ke studio.
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocationType("onsite")}
                        aria-pressed={locationType === "onsite"}
                        className={`rounded-xl border px-4 py-3 text-left transition ${
                          locationType === "onsite"
                            ? "border-brand bg-brand-soft/40"
                            : "border-line bg-white hover:border-brand/70"
                        }`}
                      >
                        <span className="block text-sm font-medium text-ink">{BOOKING_LOCATION_LABEL.onsite}</span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted">
                          Tim studio datang ke lokasi acara.
                        </span>
                      </button>
                    </div>
                    {locationType === "onsite" ? (
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <Field label="Alamat lokasi acara">
                          <Input
                            value={eventAddress}
                            onChange={(e) => setEventAddress(e.target.value)}
                            placeholder="Nama gedung, jalan, kota"
                            maxLength={300}
                            minLength={5}
                            required
                            autoComplete="off"
                          />
                        </Field>
                        <Field label="Link Google Maps (opsional)" hint="Tempel link share lokasi agar mudah dicari.">
                          <Input
                            type="url"
                            value={eventMapsUrl}
                            onChange={(e) => setEventMapsUrl(e.target.value)}
                            placeholder="https://maps.google.com/…"
                            maxLength={500}
                            autoComplete="off"
                          />
                        </Field>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-line bg-white p-3.5">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink">Alamat studio</p>
                          <p className="mt-1 break-words text-sm leading-relaxed text-ink-2">
                            {studioAddress || "Alamat studio akan dikonfirmasi via WhatsApp."}
                          </p>
                          {studioMapsUrl ? (
                            <a
                              href={studioMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex text-xs font-medium text-brand hover:underline"
                            >
                              Buka di Google Maps
                            </a>
                          ) : null}
                        </div>
                      </div>
                    )}
                    <Field
                      label="Jumlah orang yang dirias"
                      hint="Wajib diisi, 1 sampai 100 orang. Total layanan dihitung per orang."
                      error={peopleCountValue === null ? "Isi jumlah orang 1 sampai 100." : undefined}
                      className="mt-4 max-w-xs"
                    >
                      <Input
                        value={peopleCount}
                        onChange={(e) => setPeopleCount(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
                        placeholder="Contoh: 2"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={3}
                        autoComplete="off"
                        required
                        aria-invalid={peopleCountValue === null}
                      />
                    </Field>
                  </div>

                  <Field label="Catatan & kebutuhan tambahan (opsional)" className="mt-4" hint="Warna outfit, request look, atau kebutuhan lain yang perlu disiapkan studio.">
                    <Textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ceritakan singkat acara, look yang kamu inginkan, dan kebutuhan tambahan…"
                      maxLength={500}
                      rows={3}
                    />
                  </Field>

                  <Field
                    label="Kode voucher (opsional)"
                    hint="Potongan voucher dihitung saat booking dibuat. Biaya transport dan tambahan dikonfirmasi studio."
                    className="mt-4 max-w-xs"
                  >
                    <Input
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30))}
                      placeholder="Contoh: RIAS10"
                      autoComplete="off"
                      maxLength={30}
                    />
                  </Field>

                  <div className="mt-6">
                    <p className="label">Pilihan pembayaran</p>
                    <div className={`grid gap-3 ${dpEnabled ? "sm:grid-cols-2" : ""}`}>
                      {dpEnabled ? (
                        <button
                          type="button"
                          onClick={() => setPaymentOption("dp")}
                          className={`rounded-xl border p-4 text-left transition ${
                            effectiveOption === "dp"
                              ? "border-brand bg-brand-soft/40"
                              : "border-line bg-white hover:border-brand/70"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-ink">Bayar DP {Math.min(99, Math.max(1, Math.round(dpPercent)))}%</span>
                            <WalletCards className="h-4 w-4 text-brand" />
                          </div>
                          <p className="mt-2 font-display text-2xl text-ink">
                            {totalReady ? formatIDR(dueInfo?.due ?? total) : "Isi jumlah orang"}
                          </p>
                          {totalReady ? (
                            <p className="mt-1 text-xs text-muted">
                              Sisa {formatIDR(total - (dueInfo?.due ?? total))} dibayar kemudian.
                            </p>
                          ) : null}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setPaymentOption("full")}
                        className={`rounded-xl border p-4 text-left transition ${
                          effectiveOption === "full"
                            ? "border-brand bg-brand-soft/40"
                            : "border-line bg-white hover:border-brand/70"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-ink">Bayar lunas</span>
                          <ShieldCheck className="h-4 w-4 text-brand" />
                        </div>
                        <p className="mt-2 font-display text-2xl text-ink">
                          {totalReady ? formatIDR(total) : "Isi jumlah orang"}
                        </p>
                        <p className="mt-1 text-xs text-muted">Sekali bayar, selesai. Slot langsung menunggu verifikasi.</p>
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-line bg-paper px-4 py-3 text-xs leading-relaxed text-muted sm:text-[0.8rem]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                    <span>
                      Setelah menekan tombol booking, slot ditahan <strong className="font-medium text-ink">{holdMinutes} menit</strong>.
                      Kamu langsung diarahkan ke halaman pembayaran untuk melihat QRIS / rekening dan mengunggah bukti
                      bayar sebesar <strong className="font-medium text-ink">{totalReady ? formatIDR(dueInfo?.due ?? total) : "nominal sesuai jumlah orang"}</strong>.
                    </span>
                  </div>

                  <div className="mt-5">
                    <TurnstileWidget key={turnstileAttempt} onToken={setTurnstileToken} />
                    {turnstileEnabled ? (
                      <p className="mt-2 text-xs leading-relaxed text-muted">
                        Verifikasi keamanan ini hanya untuk membuat booking. Unggah bukti bayar di halaman status tanpa
                        verifikasi keamanan tambahan.
                      </p>
                    ) : null}
                  </div>

                  <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <Button variant="ghost" className="w-full sm:w-auto" onClick={() => goStep(2)} disabled={submitting}>
                      <ArrowLeft className="h-4 w-4" />
                      Ganti jadwal
                    </Button>
                    <Button
                      size="lg"
                      loading={submitting}
                      disabled={!selectedSlot || peopleCountValue === null || (turnstileEnabled && !turnstileToken)}
                      onClick={() => void submitBooking()}
                      className="w-full sm:w-auto"
                    >
                      {submitting ? "Memproses…" : "Buat Booking & Lanjut Bayar"}
                      {!submitting ? <ChevronRight className="h-4 w-4" /> : null}
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-muted">
              <Link href="/layanan" className="font-medium text-ink-2 hover:text-brand">
                ← Lihat katalog layanan lengkap
              </Link>
              <a href={waLink(waNumber, waMessage)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand-deep hover:underline">
                <WhatsAppIcon className="h-3.5 w-3.5" />
                Bingung? Tanya via WhatsApp
              </a>
            </div>
          </div>

          {/* --------------------------- Summary sidebar --------------------------- */}
          <aside className="min-w-0 lg:col-span-4">
            <Card className="overflow-hidden lg:sticky lg:top-24">
              {selectedService ? (
                <>
                  <div className="h-36 overflow-hidden border-b border-line bg-paper">
                    <SmartImage src={selectedService.coverUrl} alt={selectedService.name} sizes="(max-width: 1024px) 100vw, 360px" className="h-full w-full object-cover" />
                  </div>
                  <div className="space-y-3 p-5 text-sm">
                    <div>
                      <p className="text-xs font-medium text-brand">{selectedService.category}</p>
                      <p className="mt-1 font-display text-xl leading-tight text-ink">{selectedService.name}</p>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Tanggal</span>
                      <span className="text-right font-medium text-ink">
                        {dateKey && selectedSlot ? formatDateID(dateKey, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Belum dipilih"}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Jam</span>
                      <span className="text-right font-medium text-ink">
                        {selectedSlot ? formatTimeRange(selectedSlot.startAt, selectedSlot.endAt) : "Belum dipilih"}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-muted">Durasi</span>
                      <span className="text-right font-medium text-ink">
                        {selectedService.mode === "hourly" ? `${hours ?? selectedService.minHours} jam` : `${selectedService.durationMinutes} menit`}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-1 text-muted">
                        <Users className="h-3.5 w-3.5" />
                        Jumlah orang
                      </span>
                      <span className="text-right font-medium text-ink">
                        {peopleCountValue ? `${peopleCountValue} orang` : "Belum diisi"}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-1 text-muted">
                        <MapPin className="h-3.5 w-3.5" />
                        Lokasi
                      </span>
                      <span className="min-w-0 text-right font-medium text-ink">
                        {BOOKING_LOCATION_LABEL[locationType]}
                        <span className="mt-0.5 block text-xs font-normal break-words text-muted">
                          {locationType === "onsite"
                            ? eventAddress.trim() || "Alamat belum diisi"
                            : studioAddress || "Studio"}
                        </span>
                      </span>
                    </div>
                    <div className="border-t border-dashed border-line pt-3">
                      {peopleCountValue ? (
                        <p className="mb-2 text-right text-xs text-muted">
                          {formatIDR(total / peopleCountValue)} per orang × {peopleCountValue} orang
                        </p>
                      ) : (
                        <p className="mb-2 text-right text-xs font-medium text-danger">
                          Isi jumlah orang untuk menghitung total.
                        </p>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-muted">Total</span>
                        <span className="font-medium text-ink">{totalReady ? formatIDR(total) : "Belum dihitung"}</span>
                      </div>
                      {voucherCode.trim() ? (
                        <p className="mt-1 text-right text-xs text-moss">
                          Voucher {voucherCode.trim()} diterapkan saat booking dibuat.
                        </p>
                      ) : null}
                      <div className="mt-2 flex items-center justify-between rounded-xl bg-brand-soft/40 px-3 py-2.5">
                        <span className="text-xs font-medium text-ink">
                          {effectiveOption === "dp" ? `Bayar DP ${dueInfo?.appliedDpPercent ?? dpPercent}%` : "Bayar lunas"}
                        </span>
                        <span className="font-display text-lg text-ink">
                          {totalReady ? formatIDR(dueInfo?.due ?? total) : "Lengkapi jumlah"}
                        </span>
                      </div>
                      {effectiveOption === "dp" && dueInfo && totalReady ? (
                        <p className="mt-2 text-right text-xs text-muted">Sisa pelunasan {formatIDR(dueInfo.remaining)}</p>
                      ) : null}
                    </div>
                    <div className="rounded-lg border border-line bg-paper px-3 py-3 text-xs leading-relaxed text-muted">
                      <span className="flex items-center gap-1.5 font-medium text-ink">
                        <UserRound className="h-3.5 w-3.5 text-brand" />
                        Tanpa akun, aman
                      </span>
                      <span className="mt-1.5 block">
                        Setelah booking kamu mendapat link status unik untuk pembayaran dan pantau verifikasi. Simpan
                        link tersebut.
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-5">
                  <div className="flex items-center gap-2 text-sm font-medium text-ink">
                    <WalletCards className="h-4 w-4 text-brand" />
                    Ringkasan booking
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Pilih layanan dulu, nanti ringkasan harga dan jadwal muncul di sini.
                  </p>
                  <ul className="mt-4 space-y-2.5 text-xs text-muted">
                    {[
                      "Harga jelas, tanpa biaya tersembunyi",
                      `DP ${dpPercent}% atau lunas via QRIS / transfer bank`,
                      "Slot ditahan sementara sambil menunggu pembayaran",
                      "Diverifikasi langsung oleh studio",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" strokeWidth={3} />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          </aside>
        </div>
      </>
    </div>
  );
}
