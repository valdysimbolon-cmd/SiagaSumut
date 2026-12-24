# Persiapan Uji LLM Provider Nyata Paket 7

**Tanggal pemeriksaan:** 24 Desember 2026
**Status:** adapter, validator, cache, rate limit, fallback, dan tes mock tersedia. Gemini nyata sudah diuji terbatas dari endpoint chatbot, tetapi belum berhasil menghasilkan jawaban tervalidasi; jangan menyebut Gemini live.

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
LLM_MODEL=gemini-3.8-flash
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

### Uji Gemini chatbot terbatas

Daftar model dari API Gemini merespons HTTP 200 dan mencantumkan alias `gemini-flash-latest`. Pemanggilan endpoint chatbot untuk pertanyaan gabungan Balige dengan fakta Live SiagaSumut berhasil mengambil indeks banjir `9.66` dan longsor `16.58`, tetapi panggilan generasi model yang dikonfigurasi lama menghasilkan HTTP 404 `NOT_FOUND`. Percobaan terbatas dengan alias yang tersedia menghasilkan HTTP 503 `UNAVAILABLE`; percobaan model lain yang terdaftar melewati timeout 12 detik. Semua respons jatuh dengan benar ke template dan panduan deterministik, sehingga hasil ini **bukan** bukti Gemini live.

Runtime menormalkan konfigurasi lama `gemini-2.0-flash` ke `gemini-3.8-flash` tanpa mengubah `backend/.env`. `GROQ_API_KEY` tidak dikonfigurasi pada environment uji sebelumnya, jadi provider cadangan Groq tidak diuji live.

### Uji ulang chatbot 24 Desember 2026

Dengan default `gemini-3.8-flash`, `POST /assistant/chat` menjawab HTTP 200 melalui template karena panggilan provider mendapat HTTP 503 `UNAVAILABLE`: `This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.` Sebagai pembanding, `gemini-3.5-flash-lite` setelah penyesuaian instruksi grounding menghasilkan `answerSource=gemini` dan lolos validator pada pertanyaan gabungan Balige. Fakta backend yang tervalidasi: Kab. Toba, banjir 9.66/Rendah, longsor 16.58/Rendah, hujan 2.0/20.0/60.4 mm, status live, pembaruan 24 Desember 2026 pukul 13:35 WIB. Nilai berlaku pada cakupan kabupaten/kota, bukan pengukuran khusus Balige. API key tidak dicatat.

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

Uji provider nyata untuk chatbot masih terblokir oleh respons model 404/503/timeout, bukan oleh pembacaan atau pencatatan key. Untuk membuka blokir:

1. Periksa status model, kuota, dan akses `generateContent` untuk proyek Gemini melalui Google AI Studio; jangan kirim atau catat key.
2. Setelah endpoint provider pulih/akses model tersedia, jalankan ulang pertanyaan contoh chatbot melalui `/assistant/chat` dan pastikan `answerSource=gemini` serta fakta melewati validator.
3. Jika Groq akan dipakai sebagai cadangan, isi `GROQ_API_KEY` secara lokal pada `backend/.env`, lalu uji HTTP 429/timeout Gemini dengan provider Groq mock atau live terbatas.

Tanpa provider yang berhasil menghasilkan output tervalidasi, chatbot/pipeline tetap memakai template dan sumber jawaban tidak boleh disebut Gemini live.
