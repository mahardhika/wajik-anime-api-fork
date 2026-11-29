/**
 * The series list, and the films in it.
 */
const BASE = process.argv[2] ?? 'http://localhost:3111';
const res = await fetch(`${BASE}/anoboy/series`);
const body = await res.json();
const list = body?.data?.seriesList ?? [];

const kinds = {};
for (const s of list) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;

console.log(`http=${res.status} series=${list.length} kinds=${JSON.stringify(kinds)}`);

console.log('\n--- the series ---');
for (const s of list.filter((x) => x.kind === 'episode').slice(0, 3)) {
  console.log(`  ${String(s.title).slice(0, 30).padEnd(32)} ${String(s.airingDay ?? '').padEnd(9)} ${s.seriesPath}`);
}

console.log('\n--- the films ---');
const movies = list.filter((x) => x.kind === 'movie');
for (const m of movies.slice(0, 6)) {
  console.log(`  ${String(m.title).slice(0, 30).padEnd(32)} ${String(m.airedAt ?? '(no date)').slice(0, 25).padEnd(26)} ${m.seriesPath}`);
  console.log(`     poster: ${String(m.poster ?? '(none)').slice(0, 72)}`);
}
console.log(`\nfilms: ${movies.length}, with a poster: ${movies.filter((m) => m.poster).length}, with a date: ${movies.filter((m) => m.airedAt).length}`);
