# Persiapan Uji LLM Provider Nyata Paket 7

**Tanggal pemeriksaan:** 20 Desember 2026
**Status:** adapter, validator, cache, rate limit, fallback, dan tes mock tersedia; provider nyata belum diuji.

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

Uji provider nyata ditunda sampai API key disediakan secara aman. Tidak ada key yang dibaca atau dicatat. Tanpa provider aktif, pipeline tetap memakai template dan statusnya tidak boleh disebut live.
