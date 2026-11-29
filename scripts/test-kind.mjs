/**
 * The kind of a title, as the reference has it.
 *
 *   node scripts/test-kind.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? "http://localhost:3111";

const cases = [
  ["Meitantei Conan Movie 27: 100-man Dollar no Michishirube", "movie"],
  ["Chainsaw Man Movie: Reze-hen", "movie"],
  ["Black Clover Season 2 Episode 9", "series"],
  ["Vertex Force", "series"],
  ["One Piece", "series"],
  ["Ansatsu Kyoushitsu Movie: Minna no Jikan", "movie"],
  ["Some Title Nobody Has Ever Heard Of 9999", null],
];

let bad = 0;

for (const [title, want] of cases) {
  const res = await fetch(`${BASE}/myanimelist/kind?title=${encodeURIComponent(title)}`);
  const body = await res.json().catch(() => ({}));
  const d = body?.data?.details ?? {};

  const got = d.matched ? d.kind : null;
  const ok = got === want;
  if (!ok) bad += 1;

  console.log(
    `   ${ok ? "ok  " : "FAIL"} ${String(title).slice(0, 42).padEnd(44)} -> ${String(got).padEnd(8)} (mal: ${d.malTitle ? String(d.malTitle).slice(0, 34) : "-"}, type=${d.type ?? "-"}, sim=${d.similarity ?? 0})`,
  );
}

console.log(bad ? `\n${bad} FAILURES` : "\nall good");
process.exit(bad ? 1 : 0);
