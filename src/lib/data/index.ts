import type { Backend } from "@/lib/backend";
import { HAS_SUPABASE } from "@/lib/backend";
import { emitChange } from "./events";
import { demoBackend } from "./demo";
import { supabaseBackend } from "./supabase";

const READ_METHODS = new Set([
  "getPublicData",
  "getQuoteService",
  "getAvailability",
  "getBookingByToken",
  "getSession",
  "adminSnapshot",
  "getDataUsage",
  "getGoogleBusy",
  "subscribe",
]);

const base = HAS_SUPABASE ? supabaseBackend : demoBackend;

/**
 * Wraps every mutation so open screens refresh immediately, even before
 * Supabase Realtime delivers the database signal.
 */
export const backend: Backend = new Proxy(base, {
  get(target, prop, receiver) {
    const value = Reflect.get(target, prop, receiver) as unknown;
    if (typeof value !== "function") return value;
    if (typeof prop === "string" && !READ_METHODS.has(prop)) {
      return (...args: unknown[]) =>
        Promise.resolve((value as (...a: unknown[]) => unknown).apply(target, args)).then((result) => {
          emitChange();
          return result;
        });
    }
    return (value as (...a: unknown[]) => unknown).bind(target);
  },
});
