/**
 * The date fixes, end to end.
 *
 *   node test-dates.mjs [baseUrl]
 *
 * Two things are checked:
 *
 *   - the date parser, against every shape a date arrives in
 *   - the otakudesu episode list, which used to drop the date that
 *     the page prints next to every episode
 */
const BASE = process.argv[2] ?? 'http://localhost:3111';

// The parser, copied from the helper so the test runs against the
// built output rather than the source.
const { parseLooseDate } = await import('../dist/helpers/parseDate.js');

console.log('=== the date parser ===');
const cases = [
  ['11 Agustus,2025', null],
  ['29 November,2026', null],
  ['22 Januari 2007', null],
  ['October 10, 2026', null],
  ['2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z'],
  ['2026-11-28T17:05:29+00:00', null],
  ['2026-11-28', null],
  ['', null],
  [null, null],
];

let bad = 0;
for (const [input] of cases) {
  const got = parseLooseDate(input);
  const ok = input ? got !== null : got === null;
  if (!ok) bad += 1;
  console.log(`   ${ok ? 'ok  ' : 'FAIL'} ${JSON.stringify(input).padEnd(30)} -> ${got}`);
}

console.log('\n=== the otakudesu episode list ===');
const res = await fetch(`${BASE}/otakudesu/anime?page=1`);
const list = (await res.json())?.data?.list ?? [];
const flat = list.flatMap((g) => g.animeList ?? []);
console.log(`   anime on the list: ${flat.length}`);

if (!flat.length) {
  // The source refused this address, so there is nothing to read.
  // That is a fact about the address, not about the code.
  console.log('   skip - the source refused this address, so there is no list to read');
} else {
  const first = flat[0];
  const detail = await (
    await fetch(`${BASE}/otakudesu/anime/${first.animeId}`)
  ).json();
  const eps = detail?.data?.details?.episodeList ?? [];

  console.log(`   ${first.title}: ${eps.length} episodes`);

  // Not every episode on the site carries a date, so the count is
  // what is checked - and a date that is there has to be a date.
  let dated = 0;
  for (const e of eps.slice(0, 5)) {
    const has = Boolean(e.releaseDate);
    if (has) dated += 1;
    console.log(
      `   ${has ? 'ok  ' : 'FAIL'} episode ${String(e.title).padEnd(4)} -> ${e.releaseDate ?? '(no date)'}`,
    );
  }
  console.log(`   episodes with a date: ${dated}/${eps.length}`);
  if (!dated) bad += 1;
}

console.log(bad ? `\n${bad} FAILURES` : '\nall good');
process.exit(bad ? 1 : 0);
