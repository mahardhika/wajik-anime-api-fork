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

import { execFile } from "node:child_process";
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
 * Is this an answer that means "this address is not welcome here"?
 */
export function isRefused(status: number): boolean {
  return REFUSED.has(status);
}

/**
 * The proxy that is set, if there is one.
 *
 * This is the setting itself and not the state of it: a proxy that
 * has broken the connection for the client of undici is still a
 * proxy that curl can go out through - the two talk to the same wall
 * in their own ways, and one of them can be let in where the other
 * is not.
 */
export function proxyAddress(): string | null {
  return proxyUrl ?? null;
}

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

/**
 * A question that is asked with curl.
 *
 * The wall of some sites looks at the fingerprint of the TLS
 * handshake, and the one of node is asked for a challenge while the
 * one of curl is let in - so the question is asked with curl, and
 * the answer is read from what curl brings back.
 *
 * The version of the protocol is left to curl: the wall lets the
 * second version of http through and refuses the first one, so the
 * question is not pinned to either of them.
 */
export interface CurlInit {
  /** The way the question is asked. */
  method?: string;
  /** The headers that go with it. */
  headers?: Record<string, string>;
  /** The body of the question. */
  body?: string;
  /**
   * The proxy to go out through.
   *
   * Null means no proxy at all - the question goes out from the
   * address of this machine.
   */
  proxy?: string | null;
}

/**
 * What curl brought back.
 */
export interface CurlAnswer {
  ok: boolean;
  status: number;
  body: string;
  error?: string;
}

/**
 * The environment of the question, without the proxies it may carry.
 *
 * A machine can carry a proxy of its own, and then the question
 * would go out through it - even when the question asks for the
 * address of this machine. So the proxies are taken out of the
 * environment of curl, and the proxy that is asked for is given to
 * curl on its own.
 */
function withoutProxyEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };

  for (const key of [
    "http_proxy",
    "https_proxy",
    "all_proxy",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
  ]) {
    delete env[key];
  }

  return env;
}

/**
 * Ask a question with curl.
 *
 * @param url the address that is asked
 * @param init the way of the question and the proxy to ask through
 */
export async function fetchWithCurl(
  url: string | URL,
  init: CurlInit = {},
): Promise<CurlAnswer> {
  const args = ["-sS", "--compressed", "--max-time", "40", "-w", "\n%{http_code}"];
  const proxy = init.proxy === undefined ? proxyUrl : init.proxy;
  const env = withoutProxyEnv();

  if (proxy) {
    args.push("--proxy", proxy);
    // The proxy of the setting is the one that is used - so the
    // names of the machine that say "not through a proxy here" are
    // put aside.
    delete env.no_proxy;
    delete env.NO_PROXY;
  } else {
    // Without a proxy the question must not fall back on one - it
    // goes out from the address of this machine, which the site
    // counts apart from the address of a proxy.
    args.push("--noproxy", "*");
  }

  for (const [key, value] of Object.entries(init.headers ?? {})) {
    args.push("-H", `${key}: ${value}`);
  }

  const method = (init.method ?? "GET").toUpperCase();

  if (method !== "GET" && method !== "HEAD") {
    args.push("-X", method);

    if (init.body) args.push("--data", init.body);
  }

  args.push(String(url));

  try {
    const { stdout } = await new Promise<{ stdout: string }>((resolve, reject) => {
      execFile("curl", args, { maxBuffer: 64 * 1024 * 1024, env }, (err, stdout) => {
        if (err) reject(err);
        else resolve({ stdout });
      });
    });

    // The status is written after the body, on its own line.
    const cut = stdout.lastIndexOf("\n");
    const body = cut > -1 ? stdout.slice(0, cut) : stdout;
    const status = Number(stdout.slice(cut + 1).trim()) || 0;

    return { ok: status >= 200 && status < 300, status, body };
  } catch (err) {
    return { ok: false, status: 0, body: "", error: String((err as Error)?.message ?? err) };
  }
}

/**
 * What curl brought back, read as json.
 */
export interface CurlJsonAnswer {
  ok: boolean;
  status: number;
  json: unknown;
  error?: string;
}

/**
 * Ask a question with curl and read the answer as json.
 *
 * @param url the address that is asked
 * @param init the way of the question and the proxy to ask through
 */
export async function fetchJsonWithCurl(
  url: string | URL,
  init: CurlInit = {},
): Promise<CurlJsonAnswer> {
  const answer = await fetchWithCurl(url, init);

  if (!answer.ok) {
    return {
      ok: false,
      status: answer.status,
      json: null,
      error: answer.error ?? `the answer was ${answer.status}`,
    };
  }

  try {
    return { ok: true, status: answer.status, json: JSON.parse(answer.body) };
  } catch {
    // The answer was not json - so there is nothing to read here.
    return { ok: false, status: answer.status, json: null, error: "the answer was not json" };
  }
}
