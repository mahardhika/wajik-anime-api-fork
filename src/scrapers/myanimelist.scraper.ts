/**
 * myanimelist: the reference that says what a title is.
 *
 * The reference answers a question about a title in one of two ways.
 * When several titles match, it answers with a table, and every row
 * of that table carries the type - "Movie" against "TV" - next to the
 * number of episodes. When exactly one title matches, it answers
 * with the page of that title, and the page says the same thing in
 * its information block.
 *
 * So both answers are read, and the answer comes from a reference
 * rather than from reading the word "Movie" in a title.
 *
 * The answers are kept for a while: the catalogue asks about the same
 * titles over and over, and the reference does not change.
 */

import { parse } from "node-html-parser";
import { fetchHtml } from "@helpers/httpClient.js";

const MAL_BASE = "https://myanimelist.net";

const userAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

/**
 * How long an answer is kept.
 *
 * The catalogue asks about the same titles over and over, and the
 * reference does not change its mind, so the answer is kept for
 * hours rather than minutes.
 */
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * The pause between two questions.
 *
 * The reference is a public site and it is asked about every title
 * in the catalogue, so the questions are spread out instead of
 * arriving all at once.
 */
const SEARCH_DELAY_MS = 400;

let lastSearchAt = 0;

async function pauseBetweenSearches(): Promise<void> {
  const wait = SEARCH_DELAY_MS - (Date.now() - lastSearchAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastSearchAt = Date.now();
}

const cache = new Map<string, { at: number; value: MalSearch }>();

export interface MalRow {
  id: number;
  title: string;
  type: string;
  episodes: number | null;
}

export interface MalSearch {
  rows: MalRow[];
}

/** The types the reference uses. */
const TYPES = new Set([
  "TV",
  "OVA",
  "Movie",
  "Special",
  "ONA",
  "Music",
  "TV Special",
  "TV Short",
]);

/**
 * The question.
 *
 * A title carries a subtitle and a season marker, and the reference
 * answers a question that long with a page that holds no results at
 * all. So the question is asked with the first few words, which is
 * the part that names the title.
 */
export function buildQuery(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);

  return words.slice(0, 6).join(" ");
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * One title, read from the page of that title.
 */
function parseAnimePage(html: string, url: string): MalRow | null {
  const typeMatch = html.match(
    /<span class="dark_text">\s*Type:\s*<\/span>\s*<a[^>]*>([^<]{1,24})<\/a>/i
  );
  if (!typeMatch) return null;

  const episodesMatch = html.match(
    /<span class="dark_text">\s*Episodes:\s*<\/span>\s*(\d+)/i
  );

  const id = Number(
    url.match(/\/anime\/(\d+)/)?.[1] ??
      html.match(/canonical"\s+href="[^"]*\/anime\/(\d+)/)?.[1] ??
      0
  );

  const title = decodeEntities(
    html.match(/property="og:title"\s+content="([^"]*)"/)?.[1] ?? ""
  );

  return {
    id,
    title,
    type: decodeEntities(typeMatch[1] ?? "").trim(),
    episodes: episodesMatch ? Number(episodesMatch[1]) : null,
  };
}

/**
 * The rows of the result table.
 *
 * A row is read by the type in it: the type is the one cell that
 * names a kind of thing, and the title is the cell before it. The
 * columns are not in the same place on every page, so they are found
 * rather than counted.
 */
function parseTable(html: string): MalRow[] {
  const document = parse(html, { parseNoneClosedTags: true });

  const rows: MalRow[] = [];
  const seen = new Set<number>();

  for (const row of document.querySelectorAll("tr")) {
    const cells = row.querySelectorAll("td");
    if (cells.length < 3) continue;

    const texts = cells.map((cell) => cell.text.replace(/\s+/g, " ").trim());

    let typeAt = -1;
    for (let i = 0; i < texts.length; i += 1) {
      if (TYPES.has(texts[i] ?? "")) {
        typeAt = i;
        break;
      }
    }
    if (typeAt < 1) continue;

    let id = 0;
    for (const anchor of row.querySelectorAll("a")) {
      const href = anchor.getAttribute("href") ?? "";
      const found = href.match(/\/anime\/(\d+)/);
      if (found) {
        id = Number(found[1]);
        break;
      }
    }
    if (!id || seen.has(id)) continue;

    const rawTitle = decodeEntities(texts[typeAt - 1] ?? "").replace(/\s+add\s+.*$/i, "").trim();
    if (!rawTitle) continue;

    seen.add(id);

    rows.push({
      id,
      title: rawTitle,
      type: texts[typeAt] ?? "",
      episodes: Number(texts[typeAt + 1] ?? "") || null,
    });
  }

  return rows;
}

/**
 * The titles the reference answered with.
 */
function parseRows(html: string, url: string): MalRow[] {
  const one = parseAnimePage(html, url);
  if (one) return [one];

  return parseTable(html);
}

async function search(title: string): Promise<MalSearch> {
  await pauseBetweenSearches();

  const query = buildQuery(title);
  const url = `${MAL_BASE}/anime.php?q=${encodeURIComponent(query)}&cat=anime`;

  const response = await fetchHtml(url, {
    headers: {
      "user-agent": userAgent,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
    },
  });

  const html = await response.text();

  return { rows: parseRows(html, response.url || url) };
}

/**
 * The answer for a title, kept for an hour.
 */
export async function lookup(title: string): Promise<MalSearch> {
  const key = title.trim().toLowerCase();
  const hit = cache.get(key);

  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return hit.value;
  }

  const value = await search(title);
  cache.set(key, { at: Date.now(), value });

  return value;
}

/**
 * How alike two titles are, from 0 to 1.
 *
 * The words are compared, not the letters: the reference writes
 * "100-man Dollar no Michishirube" where the source writes
 * "100-man Dollar no Michishirube", but one of them may drop a
 * subtitle or add a season marker. So the words they share decide.
 */
export function titleSimilarity(a: string, b: string): number {
  const words = (value: string) =>
    new Set(
      value
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 1),
    );

  const left = words(a);
  const right = words(b);

  if (!left.size || !right.size) return 0;

  let shared = 0;
  for (const word of left) {
    if (right.has(word)) shared += 1;
  }

  return shared / Math.max(left.size, right.size);
}

/**
 * The type of a title, as the reference has it.
 *
 * The search is answered by relevance, so the best match is the
 * closest row - but only when it is close enough to the title that
 * was asked about. A reference that knows a different title says
 * nothing about this one.
 */
export async function resolveKind(title: string): Promise<{
  matched: boolean;
  kind: "movie" | "series" | null;
  type: string | null;
  episodes: number | null;
  malId: number | null;
  malTitle: string | null;
  similarity: number;
}> {
  const { rows } = await lookup(title);

  const empty = {
    matched: false,
    kind: null,
    type: null,
    episodes: null,
    malId: null,
    malTitle: null,
    similarity: 0,
  };

  if (!rows.length) return empty;

  const first = rows[0];
  if (!first) return empty;

  let best: MalRow = first;
  let bestScore = titleSimilarity(title, best.title);

  for (const row of rows.slice(1, 8)) {
    const score = titleSimilarity(title, row.title);
    if (score > bestScore) {
      best = row;
      bestScore = score;
    }
  }

  // Below this, the reference is talking about something else.
  if (bestScore < 0.5) {
    return { ...empty, similarity: Number(bestScore.toFixed(3)) };
  }

  const type = best.type.trim();
  const isMovie = /^movie$/i.test(type);

  return {
    matched: true,
    kind: isMovie ? "movie" : "series",
    type,
    episodes: best.episodes,
    malId: best.id,
    malTitle: best.title,
    similarity: Number(bestScore.toFixed(3)),
  };
}

const myanimelistScraper = {
  lookup,
  resolveKind,
  titleSimilarity,
  buildQuery,
};

export default myanimelistScraper;
