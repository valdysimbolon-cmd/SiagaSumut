# Persiapan Uji LLM Provider Nyata Paket 7

**Tanggal pemeriksaan:** 24 Desember 2026
**Status:** adapter, validator, cache, rate limit, fallback, dan tes mock tersedia; provider nyata belum diuji karena API key Groq/Gemini tidak tersedia di environment.

## Pilihan provider

Provider utama dipilih dari Groq atau Gemini setelah Reski/tim membuat API key dan menyimpannya hanya di `backend/.env` atau secret manager backend.

Groq:

```dotenv
LLM_PROVIDER=groq
GROQ_API_KEY=
LLM_MODEL=llama-3.3-70b-versatile
LLM_TIMEOUT_SECONDS=12
LLM_MIN_INTERVAL_SECONDS=1
```

Gemini:

```dotenv
LLM_PROVIDER=gemini
GEMINI_API_KEY=
LLM_MODEL=gemini-2.0-flash
LLM_TIMEOUT_SECONDS=12
LLM_MIN_INTERVAL_SECONDS=1
```

Jangan menempel API key pada chat, Git, frontend, dokumentasi, atau variabel `VITE_`.

## Uji terbatas

Setelah key disediakan, jalankan hanya tiga penjelasan:

```powershell
python -m pipeline.run_forecasts --llm-max-explanations 3
```

Flag ini tidak boleh digabungkan dengan `--publish`. Pipeline harus mencatat:

- provider dan model;
- jumlah panggilan;
- cache hit;
- fallback template;
- penolakan validator;
- panggilan yang dilewati karena limit;
- durasi panggilan;
- durasi refresh;
- contoh output lulus dan ditolak.

### Hasil yang benar-benar dijalankan pada 24 Desember 2026

Perintah terbatas dijalankan tanpa key/provider dan tanpa `--publish`. Hasil ringkas:

```text
published=false, regions=33, weatherRecords=99, riskRecords=198
forecastDates=2026-12-24..2026-12-26
provider=none, calls=0, templateOnly=198, status=complete
```

Ini membuktikan alur refresh terbatas tanpa publish, bukan panggilan LLM live. Tes mock backend membuktikan validator menerima/menolak keluaran, template dipakai saat provider offline, timeout, HTTP 429, atau isi tidak valid, serta pembatasan maksimal tiga panggilan. Panel menunjukkan sumber `LLM Groq tervalidasi`, `LLM Gemini tervalidasi`, atau `template` sesuai `explanationSource`.

## Kriteria penerimaan manusia

- bahasa Indonesia mudah dipahami;
- wilayah, tanggal, bahaya, skor, dan level sesuai fakta;
- angka tidak dikarang;
- saran sesuai tindakan terstruktur dan panduan mitigasi;
- tidak menyatakan kepastian bencana;
- tidak memberi instruksi evakuasi spesifik di luar panduan resmi;
- kegagalan provider, timeout, HTTP 429, dan output invalid menghasilkan template fallback;
- cache mencegah panggilan ulang untuk fakta/provider/model yang sama.

LLM hanya memparafrase fakta terstruktur; tidak menghitung skor, level, hujan, atau `mlScore`.

## Keputusan saat ini

Uji provider nyata ditunda sampai API key disediakan secara aman. Tidak ada key yang dibaca atau dicatat. Untuk membuka blokir:

1. Isi `LLM_PROVIDER=groq` dan `GROQ_API_KEY` di `backend/.env` (atau pilih Gemini dengan `LLM_PROVIDER=gemini` dan `GEMINI_API_KEY`); jangan kirim key melalui chat atau commit.
2. Dari PowerShell, jalankan `Set-Location backend` lalu `.\.venv\Scripts\python.exe -m pipeline.run_forecasts --llm-max-explanations 3`.
3. Periksa JSON ringkasan serta penjelasan lolos validator; baru kemudian putuskan apakah akan menjalankan refresh penuh dengan `--publish`.

Tanpa provider aktif, pipeline tetap memakai template dan statusnya tidak boleh disebut live.
