/**
 * Every source, so a change to one cannot quietly break another.
 *
 *   node test-sources.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://localhost:3111';

let bad = 0;

const check = async (label, path, expect = (d) => Boolean(d)) => {
  try {
    const res = await fetch(`${BASE}${path}`);
    const body = await res.json().catch(() => ({}));
    const ok = res.status === 200 && expect(body?.data ?? body);

    if (!ok) bad += 1;

    console.log(`   ${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(34)} http=${res.status}`);
    return body?.data ?? {};
  } catch (error) {
    bad += 1;
    console.log(`   FAIL ${label.padEnd(34)} ${String(error.message).slice(0, 60)}`);
    return {};
  }
};

console.log('=== the sources that were already there ===');

{
  const d = await check('otakudesu list', '/otakudesu/anime?page=1');
  const count = (d.list ?? []).reduce((n, g) => n + (g.animeList?.length ?? 0), 0);
  console.log(`       anime: ${count}`);
}

{
  const d = await check('otakudesu schedule', '/otakudesu/schedule');
  console.log(`       days: ${(d.scheduleList ?? []).length}`);
}

{
  const d = await check('otakudesu home', '/otakudesu/home');
  console.log(`       ongoing: ${(d.ongoing?.animeList ?? []).length}`);
}

{
  const d = await check('kuramanime list', '/kuramanime/anime?status=ongoing&page=1');
  console.log(`       anime: ${(d.episodeList ?? []).length}`);
}

{
  const d = await check('oploverz list', '/oploverz/anime');
  console.log(`       anime: ${(d.animeList ?? []).length}`);
}

{
  const d = await check('oploverz schedule', '/oploverz/schedule');
  console.log(`       days: ${(d.scheduleList ?? []).length}`);
}

console.log('\n=== the new one ===');
{
  const d = await check('anoboy home', '/anoboy/home', (x) => (x.recentEpisodeList ?? []).length > 0);
  console.log(`       episodes: ${(d.recentEpisodeList ?? []).length} | movies: ${(d.recentMovieList ?? []).length}`);
}
{
  const d = await check('anoboy movies', '/anoboy/movie', (x) => (x.movieList ?? []).length > 0);
  console.log(`       movies: ${(d.movieList ?? []).length}`);
}
{
  const d = await check('anoboy schedule', '/anoboy/schedule', (x) => (x.scheduleList ?? []).length > 0);
  console.log(`       days: ${(d.scheduleList ?? []).length}`);
}
{
  const home = await (await fetch(`${BASE}/anoboy/home`)).json();
  const first = home?.data?.recentEpisodeList?.[0];
  const d = await check(
    'anoboy episode',
    `/anoboy/post/${first?.animeId ?? ''}`,
    (x) => (x.details?.download?.[0]?.qualityList ?? []).length > 0,
  );
  console.log(`       hosters: ${(d.details?.download?.[0]?.qualityList ?? []).length}`);
}
{
  const d = await check(
    'anoboy movie',
    '/anoboy/post/2015/09/movie-5-centimeters-per-second',
    (x) => (x.details?.download?.[0]?.qualityList ?? []).length > 0,
  );
  console.log(`       hosters: ${(d.details?.download?.[0]?.qualityList ?? []).length}`);
}

console.log(bad ? `\n${bad} FAILURES` : '\nall good');
process.exit(bad ? 1 : 0);
