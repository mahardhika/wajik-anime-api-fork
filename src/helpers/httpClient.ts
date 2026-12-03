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
 * But a proxy that is refused is no better than a datacenter address:
 * the wall in front of a site counts the questions of an address, and
 * an address that has been refused answers 403 for everything it is
 * asked afterwards. So when the proxy is refused, the question is
 * asked again **without** it - from the address of this machine, which
 * is a different address and is counted on its own.
 *
 * The requests are made with the fetch of the undici package rather
 * than the one built into node, because the built-in one carries its
 * own copy of undici and refuses a dispatcher that comes from the
 * package - which makes it hang instead of answering.
 */

import { fetch as undiciFetch, ProxyAgent, type Dispatcher } from "undici";

const proxyUrl = process.env.SCRAPER_PROXY_URL?.trim();

let dispatcher: Dispatcher | null = null;

/**
 * How many times the proxy has broken the connection in a row.
 *
 * A proxy that is not there does not say so - it hangs until the
 * question is given up, and every question that waits for it is a
 * question that runs out of time. So when the proxy breaks the
 * connection a few times in a row, it is left alone: the questions
 * go out from this machine's own address, which is counted on its own
 * and does not have to wait for a proxy that is not coming.
 */
let broken = 0;
const BREAKS_ALLOWED = 3;

function getDispatcher(): Dispatcher | null {
  if (!proxyUrl) return null;
  if (broken >= BREAKS_ALLOWED) return null;

  if (!dispatcher) {
    dispatcher = new ProxyAgent(proxyUrl);
  }

  return dispatcher;
}

/**
 * Is a proxy in use?
 */
export function hasProxy(): boolean {
  return Boolean(proxyUrl) && broken < BREAKS_ALLOWED;
}

/**
 * The answers that mean "this address is not welcome here".
 *
 * A question that is refused is not asked again from the same address
 * - it is asked again from another one. So these answers are the
 * signal that the other way out is tried.
 */
const REFUSED = new Set([403, 429, 503]);

/**
 * Fetch, through the proxy when there is one.
 *
 * And when the proxy is refused, the question is asked again without
 * it - from this machine's own address, which the site counts apart
 * from the proxy's.
 */
export async function fetchHtml(url: string | URL, init: RequestInit = {}): Promise<Response> {
  const agent = getDispatcher();

  if (!agent) {
    return fetch(url, init);
  }

  // The proxy can refuse in two ways: with an answer (403, 429) and
  // by breaking the connection. Both mean the same thing - this way
  // out is not open - so both are caught, and the question is asked
  // again from the address of this machine.
  let answer: Response | null = null;
  let refused = false;

  try {
    answer = await undiciFetch(url as string, { ...init, dispatcher: agent } as never) as unknown as Response;
    refused = REFUSED.has(answer.status);
  } catch {
    refused = true;
    // The proxy broke the connection. When it does that a few times
    // in a row it is left alone - from then on the questions go out
    // from this machine's own address, and none of them waits for a
    // proxy that is not coming.
    broken += 1;
  }

  if (!refused && answer) return answer;

  // The proxy is not welcome here. The question is asked once more
  // from this machine's own address - and if that one is refused too,
  // the site has said no to both addresses - so the refusal is kept
  // and the site is not asked a third time.
  let direct: Response;

  try {
    direct = await fetch(url, init);
  } catch {
    if (answer) return answer;
    throw new Error("the question was refused by the proxy and by this address");
  }

  if (direct.ok || !answer) return direct;

  return answer;
}
