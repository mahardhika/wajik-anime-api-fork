/**
 * A page, asked for with curl.
 *
 * Some sites put a wall in front of themselves that looks at the
 * fingerprint of the TLS handshake - and the one of node is asked for
 * a challenge, while the one of curl is let in. So the page is asked
 * for with curl when there is one, and with the own client when there
 * is not.
 */

import { execFile } from "node:child_process";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

export interface CurlAnswer {
  ok: boolean;
  status: number;
  body: string;
  error?: string;
}

/**
 * Ask a page for, with curl.
 *
 * @param url the address of the page
 * @param headers the headers that go with it
 */
export async function fetchTextWithCurl(
  url: string,
  headers: Record<string, string> = {},
): Promise<CurlAnswer> {
  const args = ["-sS", "--http1.1", "--compressed", "--max-time", "40", "-w", "\n%{http_code}"];

  for (const [key, value] of Object.entries(headers)) {
    args.push("-H", `${key}: ${value}`);
  }

  args.push(url);

  try {
    const { stdout } = await new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
      execFile("curl", args, { maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) reject(err);
        else resolve({ stdout, stderr });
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

/** The headers every page of the reference is asked for with. */
export const MAL_HEADERS: Record<string, string> = {
  "user-agent": UA,
  accept: "text/html,application/xhtml+xml",
  "accept-language": "en-US,en;q=0.9",
};
