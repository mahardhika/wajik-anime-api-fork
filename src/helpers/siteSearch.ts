/**
 * The search of the sites that answer with a page rather than an api.
 *
 * Some sources have no api to ask - the site answers with a page of
 * links, and that page is what a reader sees when searching. This reads
 * that page the way the reader's browser does: the links that lead to a
 * title of the site are kept, and the navigation of the site is left
 * out.
 *
 * Nothing is invented here: when the site answers with no title, the
 * answer is an empty list - that is the site's answer, not a failure.
 */

import getHTML from "@helpers/getHTML.js";
import { parse } from "node-html-parser";

/** Paths that are navigation, not a title of the site. */
const NOT_A_TITLE = [
  "/search",
  "/feed",
  "/wp-json",
  "/wp-admin",
  "/wp-content",
  "/category",
  "/tag",
  "/page",
  "/author",
  "/bookmark",
  "/popular",
  "/series-lists",
  "/xmlrpc",
  "/sitemap",
  "/anime-list",
  "/jadwal",
  "/schedule",
  "/ongoing",
  "/completed",
  "/movie",
  "/contact",
  "/dmca",
  "/privacy",
  "/about",
];

export interface SiteSearchHit {
  title: string;
  /** The path of the page on the site, with a slash on both sides. */
  seriesPath: string;
}

/**
 * Read one search page of a site and keep the links that lead to a
 * title.
 *
 * @param url The address of the search of the site.
 * @param baseUrl The site itself, so links are recognised by origin.
 * @param limit How many titles to answer with.
 */
export async function searchSitePage(
  url: string,
  baseUrl: string,
  limit = 20,
): Promise<SiteSearchHit[]> {
  let html = "";

  try {
    html = await getHTML(url, "", undefined, false);
  } catch {
    // A site that does not answer has no titles to give.
    return [];
  }

  const root = parse(html, { parseNoneClosedTags: true });
  const base = new URL(baseUrl);
  const out: SiteSearchHit[] = [];
  const seen = new Set<string>();

  for (const anchor of root.querySelectorAll("a")) {
    const href = anchor.getAttribute("href") ?? "";

    if (!href) continue;

    let target: URL;

    try {
      target = new URL(href, base);
    } catch {
      continue;
    }

    if (target.origin !== base.origin) continue;

    const path = target.pathname.replace(/\/+$/, "");
    const segments = path.split("/").filter(Boolean);

    // A title lives one or two levels deep ("/2024/09/slug/" is one
    // title, not two); deeper is a listing of something else.
    if (!segments.length || segments.length > 3) continue;
    if (NOT_A_TITLE.some((bad) => path === bad || path.startsWith(`${bad}/`))) continue;
    if (segments.some((segment) => /^\d{1,2}$/.test(segment) === false && segment.length > 90)) {
      continue;
    }

    const title = (anchor.text || anchor.getAttribute("title") || "")
      .replace(/\s+/g, " ")
      .trim();

    // A link without a name is a picture or an icon, not a title.
    if (!title || title.length < 3 || title.length > 160) continue;
    if (seen.has(path)) continue;

    seen.add(path);
    out.push({ title, seriesPath: `${path}/` });

    if (out.length >= limit) break;
  }

  return out;
}
