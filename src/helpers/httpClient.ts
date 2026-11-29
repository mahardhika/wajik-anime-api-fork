import { fetch as undiciFetch, ProxyAgent, type Dispatcher } from "undici";

/**
 * The fetcher every request goes through.
 *
 * Some of the sources refuse a datacenter address and accept others.
 * That refusal is by address and not by request, so a retry from the
 * same address fails the same way - the way out is to go out through
 * an address that is accepted.
 *
 * So the proxy is a setting, not a fallback: when
 * SCRAPER_PROXY_URL names one, every request goes through it.
 *
 * The requests are made with the fetch of the undici package rather
 * than the one built into node, because the built-in one carries its
 * own copy of undici and refuses a dispatcher that comes from the
 * package - which makes it hang instead of answering.
 */

const proxyUrl = process.env.SCRAPER_PROXY_URL?.trim();

let dispatcher: Dispatcher | null = null;

function getDispatcher(): Dispatcher | null {
  if (!proxyUrl) return null;

  if (!dispatcher) {
    dispatcher = new ProxyAgent(proxyUrl);
  }

  return dispatcher;
}

/**
 * Is a proxy in use?
 */
export function hasProxy(): boolean {
  return Boolean(proxyUrl);
}

/**
 * Fetch, through the proxy when there is one.
 */
export async function fetchHtml(url: string | URL, init: RequestInit = {}): Promise<Response> {
  const agent = getDispatcher();

  if (!agent) {
    return fetch(url, init);
  }

  return undiciFetch(url as string, { ...init, dispatcher: agent } as never) as unknown as Response;
}
