"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { usePublicData } from "@/components/public/PublicShell";
import { preloadTurnstile, turnstileEnabled } from "@/components/TurnstileWidget";
import { useToast } from "@/components/ui";
import { backend } from "@/lib/data";
import {
  calculateDue,
  calculateTotal,
  normalizeBookingLocation,
  serviceDurationMinutes,
} from "@/lib/booking";
import { addDays, isDateKey, todayDateKey } from "@/lib/time";
import { isValidPhone, normalizePhone } from "@/lib/utils";
import type { BookingLocationType, DayAvailability, PaymentOption, PublicData, Service } from "@/lib/types";

const DRAFT_KEY = "aliyya.bookingDraft.v1";

type QuoteState = "idle" | "loading" | "done" | "missing";

type BookingDraft = {
  selectedServiceId: string | null;
  hours: number | null;
  dateKey: string | null;
  slotStart: string | null;
  customerName: string;
  customerPhone: string;
  notes: string;
  locationType: BookingLocationType;
  eventAddress: string;
  eventMapsUrl: string;
  peopleCount: string;
  paymentOption: PaymentOption;
  voucherCode: string;
};

function readDraft(): BookingDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      selectedServiceId: typeof parsed.selectedServiceId === "string" ? parsed.selectedServiceId : null,
      hours: typeof parsed.hours === "number" && Number.isFinite(parsed.hours) ? parsed.hours : null,
      dateKey: typeof parsed.dateKey === "string" ? parsed.dateKey : null,
      slotStart: typeof parsed.slotStart === "string" ? parsed.slotStart : null,
      customerName: typeof parsed.customerName === "string" ? parsed.customerName : "",
      customerPhone: typeof parsed.customerPhone === "string" ? parsed.customerPhone : "",
      notes: typeof parsed.notes === "string" ? parsed.notes : "",
      locationType: parsed.locationType === "onsite" ? "onsite" : "studio",
      eventAddress: typeof parsed.eventAddress === "string" ? parsed.eventAddress : "",
      eventMapsUrl: typeof parsed.eventMapsUrl === "string" ? parsed.eventMapsUrl : "",
      peopleCount: typeof parsed.peopleCount === "string" || typeof parsed.peopleCount === "number" ? String(parsed.peopleCount) : "",
      paymentOption: parsed.paymentOption === "full" ? "full" : "dp",
      voucherCode: typeof parsed.voucherCode === "string" ? parsed.voucherCode : "",
    };
  } catch {
    return null;
  }
}

export interface BookingContextValue {
  hydrated: boolean;
  data: PublicData | null;
  loading: boolean;
  error: string | null;
  today: string | null;
  quoteToken: string | null;
  quoteService: Service | null;
  quoteState: QuoteState;
  lockedByQuote: boolean;
  allServices: Service[];
  selectedServiceId: string | null;
  selectedService: Service | null;
  selectService: (id: string) => void;
  hours: number | null;
  setHours: (hours: number) => void;
  days: DayAvailability[];
  availLoading: boolean;
  availError: string | null;
  windowStart: string | null;
  setWindowStart: (date: string) => void;
  dateKey: string | null;
  setDateKey: (date: string) => void;
  slotStart: string | null;
  setSlotStart: (slot: string | null) => void;
  selectedDay: DayAvailability | null;
  selectedSlot: DayAvailability["slots"][number] | null;
  customerName: string;
  setCustomerName: (value: string) => void;
  customerPhone: string;
  setCustomerPhone: (value: string) => void;
  notes: string;
  setNotes: (value: string) => void;
  locationType: BookingLocationType;
  setLocationType: (value: BookingLocationType) => void;
  eventAddress: string;
  setEventAddress: (value: string) => void;
  eventMapsUrl: string;
  setEventMapsUrl: (value: string) => void;
  peopleCount: string;
  peopleCountValue: number | null;
  setPeopleCount: (value: string) => void;
  paymentOption: PaymentOption;
  setPaymentOption: (value: PaymentOption) => void;
  voucherCode: string;
  setVoucherCode: (value: string) => void;
  turnstileToken: string | null;
  setTurnstileToken: (value: string | null) => void;
  turnstileAttempt: number;
  submitting: boolean;
  submitBooking: () => Promise<void>;
  dpEnabled: boolean;
  dpPercent: number;
  holdMinutes: number;
  weeklyHours: PublicData["weeklyHours"];
  total: number;
  effectiveOption: PaymentOption;
  dueInfo: ReturnType<typeof calculateDue> | null;
  duration: number;
  hourOptions: number[];
}

const BookingContext = createContext<BookingContextValue | null>(null);

export function useBooking(): BookingContextValue {
  const ctx = useContext(BookingContext);
  if (!ctx) throw new Error("useBooking must be used inside BookingProvider");
  return ctx;
}

export function BookingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuote = searchParams.get("quote");
  const urlLayanan = searchParams.get("layanan");
  const { data, loading, error } = usePublicData();
  const { show } = useToast();

  const [hydrated, setHydrated] = useState(false);
  const [today, setToday] = useState<string | null>(null);
  const [quoteService, setQuoteService] = useState<Service | null>(null);
  const [quoteState, setQuoteState] = useState<QuoteState>("idle");
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [hours, setHoursState] = useState<number | null>(null);
  const [days, setDays] = useState<DayAvailability[]>([]);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState<string | null>(null);
  const [windowStart, setWindowStartState] = useState<string | null>(null);
  const [dateKey, setDateKeyState] = useState<string | null>(null);
  const [slotStart, setSlotStartState] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [locationType, setLocationType] = useState<BookingLocationType>("studio");
  const [eventAddress, setEventAddress] = useState("");
  const [eventMapsUrl, setEventMapsUrl] = useState("");
  const [peopleCount, setPeopleCount] = useState("1");
  const [paymentOption, setPaymentOption] = useState<PaymentOption>("dp");
  const [voucherCode, setVoucherCode] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileAttempt, setTurnstileAttempt] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const completedRef = useRef(false);
  const selectedServiceIdRef = useRef<string | null>(null);
  const dateKeyRef = useRef<string | null>(null);
  const quoteToken = hydrated ? urlQuote : null;

  useEffect(() => {
    preloadTurnstile();
    const draft = readDraft();
    if (draft) {
      selectedServiceIdRef.current = draft.selectedServiceId;
      dateKeyRef.current = draft.dateKey;
      setSelectedServiceId(draft.selectedServiceId);
      setHoursState(draft.hours);
      setDateKeyState(draft.dateKey);
      setSlotStartState(draft.slotStart);
      setCustomerName(draft.customerName);
      setCustomerPhone(draft.customerPhone);
      setNotes(draft.notes);
      setLocationType(draft.locationType);
      setEventAddress(draft.eventAddress);
      setEventMapsUrl(draft.eventMapsUrl);
      setPeopleCount(draft.peopleCount.trim() || "1");
      setPaymentOption(draft.paymentOption);
      setVoucherCode(draft.voucherCode);
    }
    const todayKey = todayDateKey();
    const draftDate = draft?.dateKey && isDateKey(draft.dateKey) && draft.dateKey >= todayKey ? draft.dateKey : null;
    setToday(todayKey);
    setWindowStartState(draftDate && draftDate > addDays(todayKey, 13) ? draftDate : todayKey);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!urlQuote) {
      setQuoteService(null);
      setQuoteState("idle");
      return;
    }
    let cancelled = false;
    setQuoteState("loading");
    setQuoteService(null);
    backend
      .getQuoteService(urlQuote)
      .then((svc) => {
        if (cancelled) return;
        if (!svc) {
          setQuoteState("missing");
          return;
        }
        setQuoteService(svc);
        setQuoteState("done");
        if (selectedServiceIdRef.current !== svc.id) {
          selectedServiceIdRef.current = svc.id;
          dateKeyRef.current = null;
          setSelectedServiceId(svc.id);
          setHoursState(svc.mode === "hourly" ? svc.minHours : null);
          setDateKeyState(null);
          setSlotStartState(null);
          setWindowStartState(todayDateKey());
        } else {
          setHoursState((prev) => prev ?? (svc.mode === "hourly" ? svc.minHours : null));
        }
      })
      .catch(() => {
        if (!cancelled) setQuoteState("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, urlQuote]);

  useEffect(() => {
    if (!hydrated || !data || !urlLayanan || urlQuote) return;
    const match = data.services.find((s) => s.slug === urlLayanan);
    if (!match || selectedServiceIdRef.current === match.id) return;
    selectedServiceIdRef.current = match.id;
    dateKeyRef.current = null;
    setSelectedServiceId(match.id);
    setHoursState(match.mode === "hourly" ? match.minHours : null);
    setDateKeyState(null);
    setSlotStartState(null);
    setWindowStartState(todayDateKey());
  }, [hydrated, data, urlLayanan, urlQuote]);

  useEffect(() => {
    if (!hydrated || completedRef.current) return;
    const draft: BookingDraft = {
      selectedServiceId,
      hours,
      dateKey,
      slotStart,
      customerName,
      customerPhone,
      notes,
      locationType,
      eventAddress,
      eventMapsUrl,
      peopleCount,
      paymentOption,
      voucherCode,
    };
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Storage may be blocked; in-memory navigation still works.
    }
  }, [
    hydrated,
    selectedServiceId,
    hours,
    dateKey,
    slotStart,
    customerName,
    customerPhone,
    notes,
    locationType,
    eventAddress,
    eventMapsUrl,
    peopleCount,
    paymentOption,
    voucherCode,
  ]);

  const allServices = useMemo(() => {
    const list = data?.services ?? [];
    return quoteToken && quoteService && !list.some((s) => s.id === quoteService.id) ? [...list, quoteService] : list;
  }, [data, quoteToken, quoteService]);

  const selectedService = useMemo(
    () => allServices.find((s) => s.id === selectedServiceId) ?? null,
    [allServices, selectedServiceId],
  );
  const lockedByQuote = Boolean(quoteToken && quoteService);
  const serviceId = selectedService?.id ?? null;

  const selectService = useCallback(
    (id: string) => {
      if (lockedByQuote) return;
      const svc = allServices.find((s) => s.id === id);
      if (!svc) return;
      selectedServiceIdRef.current = id;
      dateKeyRef.current = null;
      setSelectedServiceId(id);
      setHoursState(svc.mode === "hourly" ? svc.minHours : null);
      setDateKeyState(null);
      setSlotStartState(null);
      setWindowStartState(todayDateKey());
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.has("layanan")) {
          params.delete("layanan");
          const query = params.toString();
          router.replace(`${pathname}${query ? `?${query}` : ""}`);
        }
      }
    },
    [allServices, lockedByQuote, pathname, router],
  );

  const setHours = useCallback((next: number) => {
    if (next === hours) return;
    setHoursState(next);
    setSlotStartState(null);
  }, [hours]);

  const setWindowStart = useCallback((next: string) => {
    if (!isDateKey(next)) return;
    const min = today ?? todayDateKey();
    setWindowStartState(next < min ? min : next);
  }, [today]);

  const setDateKey = useCallback((next: string) => {
    if (!isDateKey(next)) return;
    const min = today ?? todayDateKey();
    if (next < min) return;
    if (next === dateKeyRef.current) return;
    dateKeyRef.current = next;
    setDateKeyState(next);
    setSlotStartState(null);
    if (!windowStart || next < windowStart || next > addDays(windowStart, 13)) {
      setWindowStartState(next);
    }
  }, [today, windowStart]);

  const setSlotStart = useCallback((slot: string | null) => {
    setSlotStartState(slot);
  }, []);

  useEffect(() => {
    if (!serviceId || !today || !windowStart) {
      setDays([]);
      return;
    }
    let cancelled = false;
    setAvailLoading(true);
    setAvailError(null);
    backend
      .getAvailability({ serviceId, quoteToken: quoteToken ?? undefined, fromDate: windowStart, days: 14, hours })
      .then((result) => {
        if (cancelled) return;
        setDays(result);
        const previousDate = dateKeyRef.current;
        const keepDate = Boolean(previousDate && result.some((d) => d.date === previousDate));
        if (!keepDate) {
          const fallback =
            result.find((d) => d.isOpen && d.slots.length > 0)?.date ??
            result.find((d) => d.isOpen)?.date ??
            result[0]?.date ??
            null;
          dateKeyRef.current = fallback;
          setDateKeyState(fallback);
          setSlotStartState(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setDays([]);
        setAvailError(err instanceof Error ? err.message : "Gagal memuat jadwal.");
      })
      .finally(() => {
        if (!cancelled) setAvailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serviceId, quoteToken, hours, today, windowStart]);

  const settings = data?.settings;
  const dpEnabled = settings?.dpEnabled ?? true;
  const dpPercent = settings?.dpPercent ?? 30;
  const holdMinutes = settings?.holdMinutes ?? 60;
  const weeklyHours = data?.weeklyHours ?? [];
  const selectedDay = days.find((d) => d.date === dateKey) ?? null;
  const selectedSlot = selectedDay?.slots.find((s) => s.startAt === slotStart) ?? null;
  const peopleCountValue = (() => {
    const trimmed = peopleCount.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const value = Number(trimmed);
    return value >= 1 && value <= 100 ? value : null;
  })();
  const total = selectedService && peopleCountValue ? calculateTotal(selectedService, hours, peopleCountValue) : 0;
  const effectiveOption: PaymentOption = dpEnabled ? paymentOption : "full";
  const dueInfo =
    selectedService && peopleCountValue ? calculateDue(total, effectiveOption, dpEnabled, dpPercent) : null;
  const duration = selectedService ? serviceDurationMinutes(selectedService, hours) : 0;
  const hourOptions = selectedService?.mode === "hourly"
    ? Array.from({ length: 8 - selectedService.minHours + 1 }, (_, i) => selectedService.minHours + i)
    : [];

  const submitBooking = useCallback(async () => {
    if (!selectedService || !selectedSlot) return;
    if (customerName.trim().length < 2) {
      show("Nama minimal 2 karakter.", "error");
      return;
    }
    if (!isValidPhone(customerPhone)) {
      show("Nomor WhatsApp tidak valid. Contoh: 081234567890.", "error");
      return;
    }
    let location: ReturnType<typeof normalizeBookingLocation>;
    try {
      location = normalizeBookingLocation({ locationType, eventAddress, eventMapsUrl, peopleCount });
    } catch (err) {
      show(err instanceof Error ? err.message : "Detail lokasi tidak valid.", "error");
      return;
    }
    if (turnstileEnabled && !turnstileToken) {
      show("Selesaikan verifikasi keamanan terlebih dahulu.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const result = await backend.createBooking({
        serviceId: selectedService.id,
        quoteToken: quoteToken ?? null,
        startAt: selectedSlot.startAt,
        hours: selectedService.mode === "hourly" ? hours ?? selectedService.minHours : null,
        customerName: customerName.trim(),
        customerPhone: normalizePhone(customerPhone),
        notes: notes.trim(),
        locationType: location.locationType,
        eventAddress: location.eventAddress,
        eventMapsUrl: location.eventMapsUrl,
        peopleCount: location.peopleCount,
        paymentOption: effectiveOption,
        voucherCode: voucherCode.trim().toUpperCase() || undefined,
        turnstileToken,
      });
      completedRef.current = true;
      try {
        window.localStorage.setItem("aliyya.lastBookingToken", result.booking.lookupToken);
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // storage may be blocked; the status URL still carries the token
      }
      router.push(`/booking/status/?token=${encodeURIComponent(result.booking.lookupToken)}&new=1`);
    } catch (err) {
      show(err instanceof Error ? err.message : "Booking gagal dibuat.", "error");
      if (turnstileEnabled) {
        setTurnstileToken(null);
        setTurnstileAttempt((value) => value + 1);
      }
      if (selectedService && today && windowStart) {
        backend
          .getAvailability({ serviceId: selectedService.id, quoteToken: quoteToken ?? undefined, fromDate: windowStart, days: 14, hours })
          .then((result) => {
            setDays(result);
            setSlotStartState(null);
          })
          .catch(() => undefined);
      }
    } finally {
      setSubmitting(false);
    }
  }, [
    selectedService,
    selectedSlot,
    customerName,
    customerPhone,
    turnstileToken,
    quoteToken,
    hours,
    notes,
    locationType,
    eventAddress,
    eventMapsUrl,
    peopleCount,
    voucherCode,
    effectiveOption,
    router,
    show,
    today,
    windowStart,
  ]);

  const value: BookingContextValue = {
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
    paymentOption,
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
  };

  return <BookingContext.Provider value={value}>{children}</BookingContext.Provider>;
}
