// Public booking creation: Turnstile (optional) + Google busy snapshot + atomic SQL RPC.
// Request: CreateBookingInput -> Response: { booking, payment }

import { handle, json, preflight, HttpError } from "../_shared/http.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { addMinutes } from "../_shared/wita.ts";
import { mapBookingRow, mapPaymentRow } from "../_shared/mappers.ts";
import { googleFreeBusy, loadGoogleConfig } from "../_shared/google.ts";
import { notifyOwners } from "../_shared/push.ts";

async function verifyTurnstile(token: string, remoteIp: string | null): Promise<void> {
  const secret = Deno.env.get("TURNSTILE_SECRET_KEY") ?? "";
  // Turnstile is enforced only when the secret is configured (same key pair as NEXT_PUBLIC_TURNSTILE_SITE_KEY).
  if (!secret) return;
  if (!token) {
    throw new HttpError(400, "Verifikasi keamanan belum selesai. Muat ulang halaman lalu coba lagi.");
  }
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp) form.set("remoteip", remoteIp);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
  if (!res.ok || !data?.success) {
    throw new HttpError(400, "Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ error: "Metode tidak didukung." }, 405);

  return handle(async () => {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body.serviceId !== "string" || typeof body.startAt !== "string") {
      return json({ error: "Data booking tidak lengkap." }, 400);
    }
    const start = new Date(body.startAt);
    if (!Number.isFinite(start.getTime())) return json({ error: "Jadwal tidak valid." }, 400);

    const locationType = body.locationType === "onsite" ? "onsite" : "studio";
    const rawAddress = typeof body.eventAddress === "string" ? body.eventAddress.trim() : "";
    const rawMaps = typeof body.eventMapsUrl === "string" ? body.eventMapsUrl.trim() : "";
    if (rawAddress.length > 300) return json({ error: "Alamat lokasi maksimal 300 karakter." }, 400);
    if (locationType === "onsite" && rawAddress.length < 5) {
      return json({ error: "Alamat lokasi onsite wajib diisi minimal 5 karakter." }, 400);
    }
    if (rawMaps.length > 500) return json({ error: "Link Google Maps maksimal 500 karakter." }, 400);
    if (rawMaps) {
      let parsed: URL;
      try {
        parsed = new URL(rawMaps);
      } catch {
        return json({ error: "Link Google Maps harus berupa URL http atau https yang valid." }, 400);
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return json({ error: "Link Google Maps harus berupa URL http atau https yang valid." }, 400);
      }
    }
    if (
      body.peopleCount === null ||
      body.peopleCount === undefined ||
      String(body.peopleCount).trim() === ""
    ) {
      return json({ error: "Jumlah orang wajib diisi, bilangan bulat 1 sampai 100." }, 400);
    }
    const peopleCount = Number(body.peopleCount);
    if (!Number.isInteger(peopleCount) || peopleCount < 1 || peopleCount > 100) {
      return json({ error: "Jumlah orang harus bilangan bulat 1 sampai 100." }, 400);
    }
    const eventAddress = locationType === "onsite" ? rawAddress : "";

    await verifyTurnstile(
      typeof body.turnstileToken === "string" ? body.turnstileToken : "",
      req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for"),
    );

    const sb = serviceClient();

    const hours =
      typeof body.hours === "number" && Number.isFinite(body.hours) ? Math.round(body.hours) : null;
    const rawVoucherCode = typeof body.voucherCode === "string" ? body.voucherCode.trim().toUpperCase() : "";
    let voucherDiscount = 0;
    let voucherCode = "";
    if (rawVoucherCode) {
      if (rawVoucherCode.length > 30) return json({ error: "Kode voucher tidak valid." }, 400);
      const { data: serviceRow, error: serviceError } = await sb
        .from("services")
        .select("mode, price, min_hours")
        .eq("id", body.serviceId)
        .maybeSingle();
      if (serviceError) throw serviceError;
      if (!serviceRow) return json({ error: "Layanan tidak ditemukan atau sudah tidak aktif." }, 400);
      const { data: voucherRow, error: voucherError } = await sb
        .from("vouchers")
        .select("*")
        .eq("code", rawVoucherCode)
        .eq("is_active", true)
        .maybeSingle();
      if (voucherError) {
        if (voucherError.code === "42P01" || voucherError.code === "PGRST205" || /does not exist/i.test(voucherError.message ?? "")) {
          return json({ error: "Fitur voucher belum aktif. Migrasi database 0010 belum diterapkan." }, 400);
        }
        throw voucherError;
      }
      if (!voucherRow) return json({ error: "Kode voucher tidak valid atau nonaktif." }, 400);
      const serviceMode = serviceRow.mode === "hourly" ? "hourly" : "session";
      const servicePrice = Number(serviceRow.price) || 0;
      const minHours = Number(serviceRow.min_hours) || 1;
      let baseTotal = servicePrice;
      if (serviceMode === "hourly") {
        const resolvedHours = hours ?? minHours;
        if (!Number.isInteger(resolvedHours) || resolvedHours < minHours || resolvedHours > 8) {
          return json({ error: "Durasi per jam tidak valid." }, 400);
        }
        baseTotal = servicePrice * resolvedHours;
      }
      baseTotal *= peopleCount;
      const minAmount = Math.max(0, Math.round(Number(voucherRow.min_amount) || 0));
      if (baseTotal < minAmount) {
        return json({ error: `Minimal transaksi voucher ${rawVoucherCode} adalah Rp ${minAmount.toLocaleString("id-ID")}.` }, 400);
      }
      voucherDiscount =
        voucherRow.discount_type === "fixed"
          ? Math.min(baseTotal, Math.max(0, Math.round(Number(voucherRow.value) || 0)))
          : Math.round((baseTotal * Math.min(100, Math.max(0, Math.round(Number(voucherRow.value) || 0)))) / 100);
      voucherCode = rawVoucherCode;
    }

    // Pass Google busy to the SQL RPC so a slot busy in Google Calendar gets rejected atomically.
    let externalBusy: Array<{ startAt: string; endAt: string }> = [];
    try {
      const cfg = await loadGoogleConfig(sb);
      const startIso = start.toISOString();
      const events = await googleFreeBusy(cfg, addMinutes(startIso, -12 * 60), addMinutes(startIso, 24 * 60));
      externalBusy = events.map((e) => ({ startAt: e.startAt, endAt: e.endAt }));
    } catch (err) {
      console.warn("Google freeBusy dilewati saat create-booking:", err instanceof Error ? err.message : err);
    }

    const legacyRpcArgs = {
      p_service_id: body.serviceId,
      p_quote_token: typeof body.quoteToken === "string" && body.quoteToken ? body.quoteToken : null,
      p_start_at: start.toISOString(),
      p_hours: hours,
      p_customer_name: typeof body.customerName === "string" ? body.customerName : "",
      p_customer_phone: typeof body.customerPhone === "string" ? body.customerPhone : "",
      p_notes: typeof body.notes === "string" ? body.notes : "",
      p_payment_option: body.paymentOption === "dp" ? "dp" : "full",
      p_external_busy: externalBusy,
    };
    let { data, error } = await sb.rpc("secure_create_booking", {
      ...legacyRpcArgs,
      p_people_count: peopleCount,
    });
    let legacyPricing = false;
    if (error) {
      const message = error.message ?? "";
      const missingOverload = error.code === "PGRST202" || /could not find the function|does not exist/i.test(message);
      if (!missingOverload) throw error;
      // shortcut: overload 10 argumen belum ada sebelum migrasi 0009; harga dikoreksi setelah RPC lama.
      const retry = await sb.rpc("secure_create_booking", legacyRpcArgs);
      data = retry.data;
      error = retry.error;
      legacyPricing = !retry.error;
    }
    if (error) throw error;

    const result = data as { booking?: Record<string, unknown>; payment?: Record<string, unknown> } | null;
    if (!result?.booking || !result?.payment) {
      throw new HttpError(500, "Respons server tidak lengkap. Coba lagi.");
    }
    let bookingRow = result.booking;
    let paymentRow = result.payment;
    let pricingPatch: Record<string, unknown> | null = null;
    if (legacyPricing) {
      const baseTotal = Number(bookingRow.total_amount) || 0;
      const totalAmount = baseTotal * peopleCount;
      const dpPercent = Number(bookingRow.dp_percent) || 0;
      const amountDue =
        bookingRow.payment_option === "dp" && dpPercent > 0
          ? Math.round((totalAmount * dpPercent) / 100)
          : totalAmount;
      pricingPatch = { total_amount: totalAmount, amount_due: amountDue };
      bookingRow = { ...bookingRow, ...pricingPatch };
      paymentRow = { ...paymentRow, amount: amountDue };
    }
    if (voucherCode) {
      const currentTotal = Number(bookingRow.total_amount) || 0;
      const totalAmount = Math.max(0, currentTotal - voucherDiscount);
      const dpPercent = Number(bookingRow.dp_percent) || 0;
      const amountDue =
        bookingRow.payment_option === "dp" && dpPercent > 0
          ? Math.round((totalAmount * dpPercent) / 100)
          : totalAmount;
      pricingPatch = {
        ...(pricingPatch ?? {}),
        total_amount: totalAmount,
        amount_due: amountDue,
        discount_amount: voucherDiscount,
        voucher_code: voucherCode,
      };
      bookingRow = { ...bookingRow, ...pricingPatch };
      paymentRow = { ...paymentRow, amount: amountDue };
    }
    const locationPatch = {
      location_type: locationType,
      event_address: eventAddress,
      event_maps_url: rawMaps,
      people_count: peopleCount,
    };
    if (typeof bookingRow.id === "string") {
      const patch = { ...locationPatch, ...(pricingPatch ?? {}) };
      const { error: patchError } = await sb.from("bookings").update(patch).eq("id", bookingRow.id);
      if (!patchError) {
        bookingRow = { ...bookingRow, ...patch };
      } else {
        // shortcut: kolom lokasi belum ada sebelum migrasi 0008; harga tetap dikoreksi bila perlu.
        console.warn("Detail lokasi booking dilewati:", patchError.message);
        if (pricingPatch) {
          if (voucherCode && !patchError.message.includes("location")) {
            throw new HttpError(500, "Gagal menyimpan diskon voucher. Pastikan migrasi 0010 sudah diterapkan.");
          }
          const { error: pricingError } = await sb.from("bookings").update(pricingPatch).eq("id", bookingRow.id);
          if (pricingError) throw new HttpError(500, "Gagal menyimpan total booking. Coba lagi.");
          bookingRow = { ...bookingRow, ...pricingPatch };
        }
      }
    }
    if (pricingPatch && typeof paymentRow.id === "string") {
      const { error: paymentError } = await sb.from("payments").update({ amount: paymentRow.amount }).eq("id", paymentRow.id);
      if (paymentError) throw new HttpError(500, "Gagal menyimpan tagihan booking. Coba lagi.");
    }
    const mappedBooking = mapBookingRow(bookingRow);
    try {
      await notifyOwners(sb, {
        title: "Booking baru",
        body: `${mappedBooking.customerName} · ${mappedBooking.serviceName} · ${mappedBooking.code}`,
        url: `/admin/booking?q=${encodeURIComponent(mappedBooking.code)}`,
        tag: `booking-${mappedBooking.id}`,
      });
    } catch (err) {
      console.warn("Push booking baru dilewati:", err instanceof Error ? err.message : err);
    }
    return json({
      booking: mappedBooking,
      payment: mapPaymentRow(paymentRow, null),
    });
  });
});
