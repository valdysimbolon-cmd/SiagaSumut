import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, Send } from 'lucide-react'
import { REGIONS } from '../data/regions'
import { getRisks } from '../services/riskApi'
import { answerMitigationQuestion, getAssistantIntent } from '../utils/mitigationAssistant'

function jakartaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function getRelevantRisk(records, regionCode, hazard) {
  const matching = records.filter((record) => (
    record
    && record.regionCode === regionCode
    && record.hazardType === hazard
    && typeof record.forecastDate === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(record.forecastDate)
  ))
  if (matching.length === 0) return null
  const today = jakartaDate()
  return matching
    .slice()
    .sort((left, right) => {
      const leftCurrent = left.forecastDate >= today
      const rightCurrent = right.forecastDate >= today
      if (leftCurrent !== rightCurrent) return leftCurrent ? -1 : 1
      return leftCurrent
        ? left.forecastDate.localeCompare(right.forecastDate)
        : right.forecastDate.localeCompare(left.forecastDate)
    })[0]
}

const INITIAL_MESSAGE = {
  id: 0,
  role: 'assistant',
  text: 'Tanyakan panduan banjir/longsor atau indeks risiko wilayah. Jawaban panduan diambil dari halaman Panduan SiagaSumut; risiko hanya dibaca dari API dan tidak menggantikan peringatan resmi.',
  references: [
    { label: 'Panduan mitigasi', href: '/panduan' },
    { label: 'Metode dan batasan', href: '/metode#formula-v1' },
  ],
}

export default function AssistantPage() {
  const [question, setQuestion] = useState('')
  const [regionCode, setRegionCode] = useState('1275')
  const [hazard, setHazard] = useState('flood')
  const [messages, setMessages] = useState([INITIAL_MESSAGE])
  const [busy, setBusy] = useState(false)
  const [nextId, setNextId] = useState(1)

  async function submit(event) {
    event.preventDefault()
    const submittedQuestion = question.trim()
    if (!submittedQuestion || busy) return

    const userMessage = { id: nextId, role: 'user', text: submittedQuestion }
    setMessages((current) => [...current, userMessage])
    setNextId((current) => current + 1)
    setQuestion('')
    setBusy(true)

    const intent = getAssistantIntent(submittedQuestion, hazard)
    let riskRecord = null
    let riskError = ''
    if (intent.type === 'risk') {
      try {
        const records = await getRisks({ hazard: intent.hazard })
        riskRecord = getRelevantRisk(records, regionCode, intent.hazard)
      } catch (error) {
        riskError = error instanceof Error ? error.message : 'Permintaan risiko gagal.'
      }
    }

    const regionName = REGIONS.find((region) => region.code === regionCode)?.name
    const answer = answerMitigationQuestion(submittedQuestion, {
      selectedHazard: hazard,
      regionName,
      riskRecord,
      riskError,
    })
    setMessages((current) => [
      ...current,
      { id: nextId + 1, role: 'assistant', ...answer },
    ])
    setNextId((current) => current + 2)
    setBusy(false)
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-5 pb-10">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-100 p-2 text-blue-800">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Asisten Mitigasi</h2>
              <p className="mt-1 text-sm text-slate-600">
                Jawaban panduan bersumber dari konten lokal. Pertanyaan risiko mengambil record API saat dikirim.
                Asisten tidak memakai LLM dan tidak memberi peringatan resmi.
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">
              Kabupaten/kota
              <select
                value={regionCode}
                onChange={(event) => setRegionCode(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
              >
                {REGIONS.map((region) => (
                  <option key={region.code} value={region.code}>{region.name}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              Jenis kejadian
              <select
                value={hazard}
                onChange={(event) => setHazard(event.target.value)}
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
              >
                <option value="flood">Banjir</option>
                <option value="landslide">Tanah longsor</option>
              </select>
            </label>
          </div>
        </section>

        <section
          aria-label="Percakapan asisten"
          aria-live="polite"
          className="min-h-72 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          {messages.map((message) => (
            <article
              key={message.id}
              className={`max-w-[95%] rounded-xl p-3 text-sm ${
                message.role === 'user'
                  ? 'ml-auto bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-800'
              }`}
            >
              <p className="whitespace-pre-line leading-relaxed">{message.text}</p>
              {message.references?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-300/70 pt-2 text-xs">
                  {message.references.map((reference) => (
                    reference.href.startsWith('/')
                      ? (
                        <Link
                          key={`${reference.href}-${reference.label}`}
                          to={reference.href}
                          className="font-semibold underline underline-offset-2"
                        >
                          {reference.label}
                        </Link>
                      )
                      : (
                        <a
                          key={`${reference.href}-${reference.label}`}
                          href={reference.href}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold underline underline-offset-2"
                        >
                          {reference.label}
                        </a>
                      )
                  ))}
                </div>
              )}
            </article>
          ))}
          {busy && <p className="text-sm text-slate-500" role="status">Memeriksa sumber...</p>}
        </section>

        <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label htmlFor="assistant-question" className="text-sm font-semibold text-slate-800">
            Pertanyaan
          </label>
          <textarea
            id="assistant-question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Contoh: apa yang harus dilakukan saat banjir?"
            className="mt-2 w-full resize-y rounded-lg border border-slate-300 p-3 text-sm"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Keadaan darurat: hubungi petugas setempat, jangan menunggu aplikasi.
            </p>
            <button
              type="submit"
              disabled={busy || !question.trim()}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              Kirim
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
