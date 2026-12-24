import type { Backend } from "@/lib/backend";
import { HAS_SUPABASE } from "@/lib/backend";
import { demoBackend } from "./demo";
import { supabaseBackend } from "./supabase";

/** Uses Supabase when both public env vars exist; otherwise a local demo adapter. */
export const backend: Backend = HAS_SUPABASE ? supabaseBackend : demoBackend;
