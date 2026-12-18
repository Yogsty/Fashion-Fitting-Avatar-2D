import type { PageLoad } from "./$types";
import { z } from "zod";
import { analytics } from "#lib/admin.ts";
import { message } from "#lib/http.ts";
export const load: PageLoad = async ({ url, fetch }) => {
  const startDate = url.searchParams.get("startDate") ?? "";
  const endDate = url.searchParams.get("endDate") ?? "";
  const dates = {
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };
  if (
    (startDate && !z.iso.date().safeParse(startDate).success) ||
    (endDate && !z.iso.date().safeParse(endDate).success) ||
    (startDate && endDate && startDate > endDate)
  )
    return {
      startDate,
      endDate,
      stats: null,
      error: "Pilih rentang tanggal yang valid.",
    };
  try {
    return {
      startDate,
      endDate,
      stats: await analytics(fetch, dates, true),
      error: "",
    };
  } catch (error) {
    return { startDate, endDate, stats: null, error: message(error) };
  }
};
