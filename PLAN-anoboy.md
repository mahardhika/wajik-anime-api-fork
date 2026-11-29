# Rencana implementasi: anoboy.at sebagai sumber baru

Bagian ini adalah rencana, dan bagian sebelumnya adalah rencana yang
sudah dijalankan. Yang ditulis di sini adalah yang tinggal dilakukan.

## 1. Apa yang anoboy.atUNY

Situsnya adalah blog WordPress: setiap episode dan setiap film adalah
satu *post*, dan setiap post punya alamat `/tahun/bulan/slug/`.

Empat hal penting yang harus diketahui sebelum menulis parser-nya:

| Yang | Bentuknya | Kenapa penting |
|---|---|---|
| Identitas post | `/2026/11/black-clover-season-2-episode-9/` | Slug saja tidak unik antar tahun, jadi id harus memuat tahun dan bulan |
| Kinds | Judul berisi "Episode N" → episode; selain itu → film | Satu daftar memuat keduanya, jadi tiap kartu harus menyebut jenisnya |
| Tanggal | `article:published_time` di data terstruktur | Inilah tanggal tayang; sumber lain tidak semuanya punya |
| Sumber media | `span.ud` (episode) atau `div[style*='margin-bottom']` (film) | Dua tata letak berbeda untuk hal yang sama |

Host yang dipakai: **Gofile**, **M4U** (mp4upload), **Mirror**
(mirrored.to), **Zippy** (zippyshare), **Anodrive**. Gofile dan
mirrored.to sudah punya resolver di sisi animewatch; mp4upload,
zippyshare dan anodrive belum.

## 2. Yang sudah dikerjakan di repo ini

Sumber anoboy sudah berjalan, bukan rancangan. Endpointnya:

| Endpoint | Isi |
|---|---|
| `GET /anoboy/home` | Episode yang baru tayang & film yang baruposted |
| `GET /anoboy/movie` | Daftar film, 15 per halaman |
| `GET /anoboy/episode` | Daftar episode yang baru tayang, 15 per halaman |
| `GET /anoboy/schedule` | Jadwal tayang per hari (7 hari, 58 seri) |
| `GET /anoboy/post/{tahun}/{bulan}/{slug}` | Detail satu episode atau film |

Bentuk responsnya:

```jsonc
// GET /anoboy/post/2026/11/black-clover-season-2-episode-9
{
  "data": {
    "details": {
      "title": "Black Clover Season 2 Episode 9",
      "animeId": "2026/11/black-clover-season-2-episode-9",
      "kind": "episode",              // "movie" untuk film
      "seriesName": "Black Clover Season 2",
      "airedAt": "2026-11-28T17:05:29.000Z",
      "episodeNumber": "9",
      "genreList": [],
      "download": [{
        "title": "Download",
        "qualityList": [
          { "title": "Gofile", "qualityList": [
            { "title": "720P", "url": "https://gofile.io/d/rKtXP7dR" }
          ]},
          { "title": "M4U",   "qualityList": [ /* mp4upload */ ]},
          { "title": "Mirror","qualityList": [ /* mirrored.to */ ]}
        ]
      }],
      "prevEpisode": { "animeId": "2026/11/black-clover-season-2-episode-8" },
      "nextEpisode": null
    }
  }
}
```

Kualitas yang tidak ada ditulis `href="none"` di halaman, dan
parser membuangnya — jadi tidak ada link yang menunjuk ke
tempat kosong.

## 3. Yang tinggal dilakukan: sisi animewatch

### 3.1 Adapter sumber

`server/src/wajik-sources.js` sudah punya satu adapter per sumber.
anoboy perlu satu lagi, dengan bentuk yang sama:

```js
anoboy: {
  listItems(data) { return data?.recentEpisodeList ?? []; },
  normaliseListItem(raw) { /* id, title, poster, kind, episodeNumber */ },
  normaliseDetail(raw, item) { /* released_at dari airedAt */ },
  extractEpisodes(detail) {
    // Satu post = satu episode, jadi daftar episode dibangun dari
    // prevEpisode/nextEpisode atau dari daftar "yang baru tayang".
  },
  collectDownloads(details) {
    // qualityList -> { quality, hosters: [{ title, url }] }
  },
}
```

Kalau `kind` = `movie`, adapter harus mengembalikannya sebagai film,
bukan episode — kalau tidak, film akan muncul sebagai "Episode 1"
di deret episode.

### 3.2 Resolver untuk host yang belum ada

Tiga host baru perlu resolver di `server/src/hoster-resolvers.js`:

- **mp4upload** (M4U) — perlu diperiksa apakah playlist-nya HLS atau
  MP4 langsung; kalau HLS, URL-nya harus lewat proxy HLS yang sudah
  ada.
- **mirrored.to** — memakai halaman yang me-redirect, jadi perlu
  mengikuti redirect dan mencari URL file aslinya.
- **zippyshare / anodrive** — keduanya untuk film, dan keduanya punya
  batas unduhan, jadi harus dipakai hanya sebagai cadangan.

Gofile sudah ada resolvernya, dan hari ini justru Gofile-lah yang
dipakai kalau film.

### 3.3 Bentuk data di server

Snapshot katalog menyimpan satu baris per episode. Untuk anoboy,
baris itu perlu dua kolom tambahan:

- `kind` — `episode` atau `movie`
- `series_name` — seri yang sedang tayang, untuk film

Tanpa `kind`, film dan episode bercampur di satu deret, dan pembaca
akan melihat "Movie 5 Centimeters Per Second" sebagai episode.

## 4. Urutan yang masuk akal

1. **Adapter + normalisasi** — tanpa ini, anoboy tidak bisa masuk
   katalog sama sekali.
2. **TRIAL: film lebih dulu** — film fewer, dan tidak menggeser
   apa pun yang sedang berjalan. Film juga satu post = satu item,
   jadi tidak ada masalah "episode mana yang terbaru".
3. **Episode airing** — baru setelah film jalan, karena episode
   menyentuh deret episode yang sedang dipakai pembaca.
4. **Resolver host baru** — hanya setelah tahu host mana yang
   benar-benar dipakai. Data dari sync menunjukkan host mana yang
   dipakai, jadi ini bisa diukur, bukan ditebak.

## 5. Yang perlu diawasi

- **Situs ini bisa berubah.** Tema WordPress-nya sudah pernah berubah
  sekali (`otakudesu.blog` sekarang memakai tema Animestream). Karena
  itu parser diuji dengan `scripts/test-sources.mjs`, dan CI
  menjalankannya sebelum image diterbitkan. Kalau tes gagal, image
  tidak terbit.
- **anoboy bukan satu-satunya sumber film.** Zippyshare dan anodrive
  punya batas unduhan, jadi film dari anoboy sebaiknya ditawarkan
  sebagai salah satu pilihan, bukan satu-satunya.
- **Tidak ada tanggal tayang per episode dari kuramanime.** anoboy
  punya, dan itu justru alasan paling berkesan dari anoboy: episode
  baru bisa langsung tahu kapan tayang.

## 6. Uji yang dipakai

```bash
# semua sumber, untuk memastikan tidak ada yang ikut rusak
node scripts/test-sources.mjs http://localhost:3001

# tanggal, untuk memastikan tanggal tidak hilang lagi
node scripts/test-dates.mjs http://localhost:3001

# sumber baru, lebih detail
node scripts/test-anoboy.mjs http://localhost:3001
```
