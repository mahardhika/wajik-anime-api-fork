/**
 * A date in the shapes the sources write it.
 *
 * The date a reader sees next to an episode is the whole point of
 * parsing it: without it the catalogue cannot say when an episode
 * aired, and every title falls back to the time the snapshot was
 * taken - which makes a week-old episode look brand new.
 *
 * Four shapes show up:
 *
 *   "11 Agustus,2025"          -> Indonesian, day first
 *   "29 November,2026"         -> the same, in another month
 *   "2026-11-28T17:05:29+00:00" -> an ISO stamp, from a meta tag
 *   "2026-11-28"               -> an ISO date
 *
 * A date that names a day but no time is a calendar day, so it is
 * read in the local zone. An ISO value is an instant, so it is read
 * as it is.
 */

const MONTHS: Record<string, number> = {
  januari: 1,
  january: 1,
  februari: 2,
  february: 2,
  maret: 3,
  march: 3,
  mei: 5,
  may: 5,
  april: 4,
  agustus: 8,
  august: 8,
  juli: 7,
  july: 7,
  juni: 6,
  june: 6,
  oktober: 10,
  october: 10,
  september: 9,
  november: 11,
  desember: 12,
  december: 12,
};

const MONTH_NAMES = Object.keys(MONTHS).join("|");

/**
 * Parse a date, or return null when there is no date to read.
 */
export function parseLooseDate(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const text = String(raw).trim();
  if (!text) return null;

  // A day, a month name and a year: "11 Agustus,2025".
  const named = text.match(
    new RegExp(`(\\d{1,2})\\s+(${MONTH_NAMES})\\s*,?\\s*(\\d{4})?`, "i")
  );

  if (named) {
    const day = Number(named[1] ?? 0);
    const month = MONTHS[(named[2] ?? "").toLowerCase()];
    const year = Number(named[3]) || new Date().getFullYear();

    if (month && day) {
      const stamp = new Date(year, month - 1, day);

      return Number.isFinite(stamp.getTime()) ? stamp.toISOString() : null;
    }
  }

  // A month, a day and a year: "October 10, 2026".
  const namedMonthFirst = text.match(
    new RegExp(`(${MONTH_NAMES})\\.?\\s+(\\d{1,2}),?\\s*(\\d{4})?`, "i")
  );

  if (namedMonthFirst) {
    const month = MONTHS[(namedMonthFirst[1] ?? "").toLowerCase()];
    const day = Number(namedMonthFirst[2] ?? 0);
    const year = Number(namedMonthFirst[3]) || new Date().getFullYear();

    if (month && day) {
      const stamp = new Date(year, month - 1, day);

      return Number.isFinite(stamp.getTime()) ? stamp.toISOString() : null;
    }
  }

  // An ISO timestamp.
  //
  // The time part is built carefully: a captured "00:00:00" already
  // carries its seconds, so adding another ":00" to it would make
  // "00:00:00:00" - which no parser accepts, and the stamp would be
  // lost. A time without seconds gets them here.
  const iso = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?)?/
  );

  if (iso) {
    const time = iso[4] ?? "00:00";
    const withSeconds = time.split(":").length === 3 ? time : `${time}:00`;
    const stamp = Date.parse(`${iso[1]}-${iso[2]}-${iso[3]}T${withSeconds}Z`);

    if (Number.isFinite(stamp)) return new Date(stamp).toISOString();

    // A stamp with a zone offset is already unambiguous.
    const fallback = Date.parse(text);

    return Number.isFinite(fallback) ? new Date(fallback).toISOString() : null;
  }

  return null;
}

/**
 * The date of an episode, read from wherever the source put it.
 */
export function pickEpisodeAirDate(...values: unknown[]): string | null {
  for (const value of values) {
    if (value instanceof Date) {
      return Number.isFinite(value.getTime()) ? value.toISOString() : null;
    }

    if (typeof value === "string") {
      const parsed = parseLooseDate(value);
      if (parsed) return parsed;
    }
  }

  return null;
}
