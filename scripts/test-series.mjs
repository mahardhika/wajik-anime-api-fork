/**
 * The series endpoints, end to end.
 *
 *   node scripts/test-series.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://localhost:3111';

const get = async (path) => {
  const res = await fetch(`${BASE}${path}`);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
};

let bad = 0;

console.log('=== the series list ===');
{
  const { status, body } = await get('/anoboy/series');
  const list = body?.data?.seriesList ?? [];
  console.log(`   http=${status} series=${list.length}`);
  if (!list.length) bad += 1;
  for (const s of list.slice(0, 3)) {
    console.log(
      `   ${String(s.title).slice(0, 32).padEnd(34)} ${String(s.airingDay ?? '').padEnd(9)} ${String(
        s.airingTime ?? '',
      ).padEnd(10)} ${s.seriesPath}`,
    );
  }
}

console.log('\n=== a series, with its episodes ===');
for (const path of ['/2017/09/black-clover/', '/2026/10/vertex-force/']) {
  const { status, body } = await get(`/anoboy/series${path}`);
  const det = body?.data?.details ?? {};
  const eps = det.episodeList ?? [];

  console.log(`   ${path} -> http=${status}`);
  console.log(`      title: ${det.title} | eps: ${det.episodeCount} | aired: ${det.airedAt}`);
  console.log(`      poster: ${String(det.poster ?? '(none)').slice(0, 60)}`);

  const dated = eps.filter((e) => e.airedAt).length;
  console.log(`      episodes with a date: ${dated}/${eps.length}`);

  for (const e of eps.slice(0, 4)) {
    console.log(
      `      ${String(e.episodeNumber ?? '').padStart(3)} | ${String(e.title).slice(0, 32).padEnd(34)} | ${e.airedAt}`,
    );
  }

  // The newest episode has to be the newest by date.
  if (eps.length >= 2) {
    const dates = eps.map((e) => e.airedAt).filter(Boolean);
    const sorted = [...dates].sort().reverse();
    const ok = dates[0] === sorted[0];
    if (!ok) bad += 1;
    console.log(`      newest first: ${ok ? 'ok' : 'FAIL'}`);
  }
  if (!eps.length || !dated) bad += 1;
}

console.log(bad ? `\n${bad} FAILURES` : '\nall good');
process.exit(bad ? 1 : 0);
