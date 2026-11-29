/**
 * The anoboy endpoints, end to end.
 *
 *   node test-anoboy.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://localhost:3111';

const get = async (path) => {
  const res = await fetch(`${BASE}${path}`);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
};

const show = (label, value) => console.log(`   ${label}: ${value}`);

console.log('=== /anoboy/home ===');
{
  const { status, body } = await get('/anoboy/home');
  const data = body?.data ?? {};
  const eps = data.recentEpisodeList ?? [];
  const mv = data.recentMovieList ?? [];
  show('http', status);
  show('episodes', eps.length);
  show('movies', mv.length);
  for (const e of eps.slice(0, 3)) {
    console.log(`     EP ${(e.title ?? '').slice(0, 40).padEnd(42)} num=${e.episodeNumber} id=${e.animeId}`);
  }
}

console.log('\n=== /anoboy/movie ===');
{
  const { status, body } = await get('/anoboy/movie');
  const mv = body?.data?.movieList ?? [];
  show('http', status);
  show('movies', mv.length);
  for (const m of mv.slice(0, 3)) {
    console.log(`     MV ${(m.title ?? '').slice(0, 40).padEnd(42)} id=${m.animeId}`);
  }
}

console.log('\n=== /anoboy/schedule ===');
{
  const { status, body } = await get('/anoboy/schedule');
  const sl = body?.data?.scheduleList ?? [];
  show('http', status);
  show('days', sl.length);
  show('series', sl.reduce((n, d) => n + (d.animeList?.length ?? 0), 0));
}

console.log('\n=== /anoboy/post (an episode) ===');
{
  const home = await get('/anoboy/home');
  const first = home.body?.data?.recentEpisodeList?.[0];
  const { status, body } = await get(`/anoboy/post/${first?.animeId ?? ''}`);
  const det = body?.data?.details ?? {};
  show('http', status);
  show('title', det.title);
  show('kind', det.kind);
  show('series', det.seriesName);
  show('aired', det.airedAt);
  show('genres', JSON.stringify(det.genreList));
  show('prev', det.prevEpisode?.title ?? '(none)');
  show('next', det.nextEpisode?.title ?? '(none)');
  for (const g of det.download?.[0]?.qualityList ?? []) {
    show(`hoster ${g.title}`, `${g.qualityList?.length ?? 0} links, first ${g.qualityList?.[0]?.url ?? ''}`);
  }
}

console.log('\n=== /anoboy/post (a movie) ===');
{
  const { status, body } = await get('/anoboy/post/2015/09/movie-5-centimeters-per-second');
  const det = body?.data?.details ?? {};
  show('http', status);
  show('title', det.title);
  show('kind', det.kind);
  show('aired', det.airedAt);
  show('genres', JSON.stringify(det.genreList));
  for (const g of det.download?.[0]?.qualityList ?? []) {
    show(`hoster ${g.title}`, `${g.qualityList?.length ?? 0} links, first ${g.qualityList?.[0]?.url ?? ''}`);
  }
}
