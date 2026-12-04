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
import { fetchTextWithCurl, MAL_HEADERS } from "@helpers/curlText.js";

const MAL_BASE = "https://myanimelist.net";

const userAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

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

/**
 * The pause between two pages of the top list.
 *
 * The list is several pages, and they are asked for one after another
 * - so the pause between them is longer than the pause between two
 * questions about a title.
 */
const TOP_LIST_DELAY_MS = 2000;

let lastSearchAt = 0;

async function pauseBetweenSearches(): Promise<void> {
  const wait = SEARCH_DELAY_MS - (Date.now() - lastSearchAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastSearchAt = Date.now();
}

const cache = new Map<string, { at: number; value: MalSearch }>();

/** The genres that were asked for, and the answer that was given. */
const genreCache = new Map<number, { at: number; value: string[] }>();

/** The countries that were asked for, and the answer that was given. */
const countryCache = new Map<number, { at: number; value: string | null }>();

export interface MalRow {
  id: number;
  title: string;
  type: string;
  episodes: number | null;
  /** The mark of the reference, out of ten. */
  score: number | null;
  /** The genres the reference gives the title. */
  genres?: string[];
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

  // The mark of the reference, on the page of the title.
  const scoreMatch = html.match(/score-label[^>]*>[^<]*<\/span>\s*<[^>]*>\s*([0-9]+(?:\.[0-9]+)?)/i);
  const mark = scoreMatch?.[1] ?? '';

  // The genres of the title, on the page of the title.
  const genres = parseGenres(html);

  return {
    id,
    title,
    type: decodeEntities(typeMatch[1] ?? "").trim(),
    episodes: episodesMatch ? Number(episodesMatch[1]) : null,
    score: /^\d{1,2}\.\d{1,2}$/.test(mark) ? Number(mark) : null,
    ...(genres.length ? { genres } : {}),
  };
}

/**
 * The studios and the networks of a title.
 *
 * They are in the box of the title, under "Studios" and "Producers".
 * A chinese animation is made by a chinese studio - Bilibili, Tencent
 * Penguin Pictures, Haoliners, Sparkly Key Animation, Big Firebird
 * and so on - and a japanese one is made by a japanese studio. The
 * reference files chinese animation under a japanese name, so the
 * studio is what says where the title comes from.
 *
 * @param {string} html
 * @returns {string[]}
 */
function parseStudios(html: string): string[] {
  const found: string[] = [];

  for (const key of ["Studios", "Producers"]) {
    const block = html.match(
      new RegExp(`<span class="dark_text">${key}:</span>(.{0,800}?)</div>`, "s"),
    );

    if (!block) continue;

    for (const anchor of (block[1] ?? "").matchAll(/>([^<]{2,45})<\/a>/g)) {
      const name = (anchor[1] ?? "").trim();

      if (name && name !== "add some" && !found.includes(name)) found.push(name);
    }
  }

  return found;
}

/**
 * The names that say the title is made in china.
 *
 * A studio, a network, or a producer of china - the animation of
 * china is made by these, and the animation of japan is not.
 */
const CHINESE_NAMES =
  /bilibili|tencent|haoliners|sparkly key|big firebird|b\.?cmay|cocover|wayayu|studio lan|line pix|webac|c-station|fengyu|coloroom|shanghai animation|iqiyi|youku|mango tv|wetv|youku tv|baidu|alibaba|jingdong|toutiao|acfun/i;

/**
 * The country the title is made in.
 *
 * The reference writes the name of the original title under the name
 * of its language - "Japanese:", "Chinese:", "Korean:" - and that is
 * the country the title comes from.
 *
 * @param {string} html
 * @returns {string | null}
 */
function parseCountry(html: string): string | null {
  const match = html.match(
    /<span class="dark_text">\s*(Japanese|Chinese|Korean):\s*<\/span>/i,
  );

  return match?.[1] ?? null;
}

/**
 * The country of a title of the reference.
 *
 * The country is on the page of the title, and the page is asked for
 * only once for a while.
 *
 * @param {number} malId
 * @returns {Promise<string | null>}
 */
export async function countryOf(malId: number): Promise<string | null> {
  if (!malId) return null;

  const hit = countryCache.get(malId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const url = `${MAL_BASE}/anime/${malId}`;

  let html = "";

  try {
    const answer = await fetchTextWithCurl(url, MAL_HEADERS);
    if (answer.ok && answer.body) html = answer.body;
    else {
      const response = await fetchHtml(url, { headers: MAL_HEADERS });
      if (response.ok) html = await response.text();
    }
  } catch {
    return null;
  }

  // The studio says where the title comes from - and for a chinese
  // animation the language of the title says nothing.
  const studios = parseStudios(html);
  const chinese = studios.some((name) => CHINESE_NAMES.test(name));

  const country = chinese ? "Chinese" : (parseCountry(html) ?? null);
  countryCache.set(malId, { at: Date.now(), value: country });

  return country;
}

/**
 * The genres the reference gives the title.
 *
 * They are written as links to the genre, and each of them is written
 * twice - once hidden, for the machine to read, and once for the
 * reader to see - so only the visible ones are kept.
 */
function parseGenres(html: string): string[] {
  const found: string[] = [];

  for (const match of html.matchAll(
    /<a[^>]*href="\/anime\/genre\/\d+\/[^"]*"[^>]*title="([^"]+)"/gi,
  )) {
    const genre = decodeEntities(match[1] ?? "").replace(/_/g, " ").trim();
    if (genre && !found.includes(genre)) found.push(genre);
  }

  return found;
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

    // The mark of the reference stands in the cell after the number of
    // episodes. It is written with two decimals ("6.60"), and a cell
    // that does not look like that is not a mark at all.
    const scoreText = (texts[typeAt + 2] ?? "").trim();
    const score = /^\d{1,2}\.\d{1,2}$/.test(scoreText)
      ? Number(scoreText)
      : null;

    rows.push({
      id,
      title: rawTitle,
      type: texts[typeAt] ?? "",
      episodes: Number(texts[typeAt + 1] ?? "") || null,
      score,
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

  // The wall of the reference looks at the fingerprint of the
  // handshake, so the page is asked for with curl - and with the own
  // client when there is no curl.
  const answer = await fetchTextWithCurl(url, MAL_HEADERS);

  if (answer.ok) {
    return { rows: parseRows(answer.body, url) };
  }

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
 * The genres of a title of the reference.
 *
 * They are on the page of the title, and the page is asked for only
 * once for a while - a title that is asked for again is answered from
 * the memory.
 *
 * @param {number} malId
 * @returns {Promise<string[]>}
 */
export async function genresOf(malId: number): Promise<string[]> {
  if (!malId) return [];

  const hit = genreCache.get(malId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const url = `${MAL_BASE}/anime/${malId}`;

  let html = "";
  try {
    const answer = await fetchTextWithCurl(url, MAL_HEADERS);
    if (answer.ok && answer.body) html = answer.body;
    else {
      const response = await fetchHtml(url, { headers: MAL_HEADERS });
      if (response.ok) html = await response.text();
    }
  } catch {
    return [];
  }

  const genres = parseGenres(html);
  genreCache.set(malId, { at: Date.now(), value: genres });

  return genres;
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
  /** The mark of the reference, out of ten. */
  score: number | null;
  /** The genres the reference gives the title. */
  genres: string[];
  /** The country the title is made in. */
  country: string | null;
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
    score: null,
    genres: [] as string[],
    country: null as string | null,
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

  // The genres are on the page of the title itself - the table of the
  // search does not carry them. So the page of the title is asked for,
  // when the row does not have them yet.
  const genres = best.genres?.length ? best.genres : await genresOf(best.id);

  // The country is on that same page: the reference writes the name of
  // the language of the original title, and that language says where
  // the title comes from.
  const country = await countryOf(best.id);

  return {
    matched: true,
    kind: isMovie ? "movie" : "series",
    type,
    episodes: best.episodes,
    malId: best.id,
    malTitle: best.title,
    score: best.score ?? null,
    genres,
    country,
    similarity: Number(bestScore.toFixed(3)),
  };
}

/** One title of the top list of the reference. */
export interface MalTopRow {
  id: number;
  title: string;
  /** The mark of the reference, out of ten. */
  score: number | null;
  rank: number;
}

/**
 * The manga that the reference holds as the most wanted.
 *
 * The reference writes its top list as a table of fifty rows a page,
 * and the pages are walked with the offset - so the list of the three
 * hundred most wanted is six questions.
 */
async function topMangaPage(skip: number, kind: 'manga' | 'anime' = 'manga'): Promise<MalTopRow[]> {
  // The list of the reference is paged with "limit" - the number of
  // titles that are behind the page. The other name for it ("offset")
  // is answered with a wall, because no visitor writes it.
  const list = kind === 'anime' ? 'topanime' : 'topmanga';
  const url = `${MAL_BASE}/${list}.php?limit=${Math.max(0, skip)}`;

  // The reference is slow, and it asks a visitor to slow down when
  // there are many of them. So a page that comes back empty - or
  // refused - is asked for again, and the pause grows every time.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await pauseBetweenSearches();

    // The wall of the reference looks at the fingerprint of the
    // handshake, so the page is asked for with curl - and with the
    // own client when there is no curl (the image of the api does
    // not always have one).
    const answer = await fetchTextWithCurl(url, MAL_HEADERS);

    let html = answer.ok ? answer.body : '';
    let status = answer.status;

    if (!html) {
      try {
        const response = await fetchHtml(url, {
          headers: {
            "user-agent": userAgent,
            accept: "text/html,application/xhtml+xml",
            "accept-language": "en-US,en;q=0.9",
          },
        });

        status = response.status;
        html = await response.text();
      } catch {
        html = '';
      }
    }

    if (!html || status === 429 || status >= 500) {
      await new Promise((resolve) => setTimeout(resolve, 8000 * (attempt + 1)));
      continue;
    }

    const rows = parseTopRows(html);

    if (rows.length) return rows;

    await new Promise((resolve) => setTimeout(resolve, 4000));
  }

  return [];
}

/**
 * The rows of the top list of one page.
 */
function parseTopRows(html: string): MalTopRow[] {
  const document = parse(html, { parseNoneClosedTags: true });
  const rows: MalTopRow[] = [];

  for (const row of document.querySelectorAll("tr.ranking-list")) {
    const rank = Number(row.querySelector(".rank span")?.text.replace(/\D/g, "") ?? 0);

    // The title is in the heading of the row, and the address of it
    // carries the number the reference knows the book by.
    const link = row.querySelector("h3 a");
    const title = decodeEntities(link?.text.replace(/\s+/g, " ").trim() ?? "");
    const id = Number(link?.getAttribute("href")?.match(/\/(?:manga|anime)\/(\d+)/)?.[1] ?? 0);

    if (!title || !id) continue;

    // The mark of the reference stands in the column of the score.
    const scoreText =
      row.querySelector("span.score-label")?.text ??
      row.querySelector("td.score span.text")?.text ??
      "";
    const score = Number(String(scoreText).replace(/[^0-9.]/g, "")) || null;

    rows.push({ id, title, rank: rank || rows.length + 1, score });
  }

  return rows;
}

/**
 * The most wanted manga of the reference.
 *
 * The list is asked for in pages of fifty, and the pages are walked
 * until the wanted number is reached or the list ends.
 */
/** How many titles a page of the list holds. */
const PER_PAGE = 50;

export async function topManga(limit = 300): Promise<MalTopRow[]> {
  return topList('manga', limit);
}

/**
 * The anime that the reference holds as the most wanted.
 *
 * The list is written like the list of the manga - a table of fifty
 * rows a page - so the same reading serves it.
 */
export async function topAnime(limit = 300): Promise<MalTopRow[]> {
  return topList('anime', limit);
}

async function topList(kind: 'manga' | 'anime', limit: number): Promise<MalTopRow[]> {
  const wanted = Math.max(1, Math.min(1000, Number(limit) || 300));
  const out: MalTopRow[] = [];
  const seen = new Set<number>();

  for (let skip = 0; out.length < wanted; skip += PER_PAGE) {
    const page = await topMangaPage(skip, kind);

    if (!page.length) break;

    if (skip > 0) {
      await new Promise((resolve) => setTimeout(resolve, TOP_LIST_DELAY_MS));
    }

    for (const row of page) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      out.push(row);

      if (out.length >= wanted) break;
    }
  }

  return out;
}

const myanimelistScraper = {
  lookup,
  resolveKind,
  topManga,
  topAnime,
  titleSimilarity,
  buildQuery,
};

export default myanimelistScraper;
