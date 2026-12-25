import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Bot, Send } from 'lucide-react'

import { postAssistantChat } from '../services/assistantApi'
import { parseAssistantMarkdown } from '../utils/assistantMarkdown'
import { getAssistantScoreFacts } from '../utils/assistantScoreFacts'

const INITIAL_MESSAGE = {
  id: 0,
  role: 'assistant',
  answer: 'Silakan bertanya bebas—tentang pemicu banjir atau longsor, arti istilah, persiapan, kondisi wilayah, atau hal lain. Penjelasan umum dibedakan dari fakta kondisi wilayah; asisten bukan peringatan resmi.',
  references: [
    { label: 'Panduan mitigasi', href: '/panduan' },
    { label: 'Metode dan batasan', href: '/metode#formula-v1' },
  ],
}

const EXAMPLE_QUESTIONS = [
  'apa saja kejadian yg bisa menaikkan resiko banjir di sibolga',
  'Apa arti istilah banjir bandang?',
  'Apa saja yang perlu disiapkan di tas darurat?',
  'saya tinggal di balige skrg, di sebuah rumah 2 lantai berbahan kayu, bagaimana kondisi balige sekarang, dan jika terjadi banjir secara tiba tiba, apa yg harus saya lakukan',
  'buatkan tabel risiko banjir dan longsor Balige hari ini, besok, dan lusa',
  'buatkan grafik curah hujan dan skor risiko Toba 3 hari',
]

const DATA_STATUS_LABELS = {
  live: 'Live',
  fallback: 'Fallback/cache',
  partial: 'Parsial',
  simulation: 'Simulasi',
  error: 'Error',
}

const HAZARD_LABELS = {
  flood: 'Banjir',
  landslide: 'Tanah longsor',
}

function formatGeneratedAt(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function formatInlineText(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    return part
  })
}

function MarkdownAnswer({ answer }) {
  const blocks = parseAssistantMarkdown(answer)

  return (
    <div className="min-w-0 space-y-3 break-words leading-relaxed">
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          const Heading = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5'
          return (
            <Heading key={index} className="font-bold text-emerald-950">
              {formatInlineText(block.text)}
            </Heading>
          )
        }
        if (block.type === 'list') {
          const List = block.ordered ? 'ol' : 'ul'
          return (
            <List
              key={index}
              className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}
            >
              {block.items.map((item, itemIndex) => (
                <li key={`${index}-${itemIndex}`} className="pl-1">
                  {formatInlineText(item)}
                </li>
              ))}
            </List>
          )
        }
        if (block.type === 'table') {
          return (
            <div key={index} className="max-w-full overflow-x-auto ss-panel border border-emerald-100">
              <table className="min-w-full text-left text-xs sm:text-sm">
                <thead className="bg-emerald-50 text-emerald-950">
                  <tr>
                    {block.headers.map((cell, cellIndex) => (
                      <th key={cellIndex} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">
                        {formatInlineText(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="bg-white">
                      {row.map((cell, cellIndex) => (
                        <td key={`${rowIndex}-${cellIndex}`} className="whitespace-nowrap px-3 py-2">
                          {formatInlineText(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        return (
          <p key={index} className="whitespace-pre-wrap">
            {formatInlineText(block.text)}
          </p>
        )
      })}
    </div>
  )
}

function ChartStatus({ status }) {
  const label = DATA_STATUS_LABELS[status] || DATA_STATUS_LABELS.error
  return (
    <span className="ss-tag bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-950">
      Data: {label}
    </span>
  )
}

function AssistantScoreCards({ facts }) {
  const scoreFacts = getAssistantScoreFacts(facts)
  if (scoreFacts.length === 0) return null

  return (
    <div className="mt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {scoreFacts.map((fact, index) => {
          const hazardLabel = HAZARD_LABELS[fact.hazardType]
          const forecastDate = typeof fact.forecastDate === 'string'
            && Number.isFinite(Date.parse(fact.forecastDate))
            ? new Intl.DateTimeFormat('id-ID', {
              dateStyle: 'medium',
              timeZone: 'UTC',
            }).format(new Date(fact.forecastDate))
            : null

          return (
            <section
              key={`${fact.regionCode}-${fact.hazardType}-${fact.forecastDate || index}`}
              aria-label={`Skor ${hazardLabel} ${fact.regionName}`}
              className="ss-panel-alt border border-emerald-100 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-emerald-950">{fact.regionName}</h4>
                  <p className="text-xs text-slate-600">{hazardLabel}</p>
                </div>
                <ChartStatus status={fact.dataStatus} />
              </div>
              <p className="mt-3 text-3xl font-bold tabular-nums text-emerald-950">
                {fact.score.toLocaleString('id-ID', { maximumFractionDigits: 2 })}
                <span className="ml-1 text-sm font-medium text-slate-600">/ 100</span>
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Indeks kewaspadaan{typeof fact.level === 'string' ? ` · ${fact.level}` : ''}
                {forecastDate && ` · Prakiraan ${forecastDate}`}
              </p>
              {fact.dataStatus === 'simulation' && (
                <p className="mt-2 text-xs font-medium text-amber-800">
                  Data simulasi, bukan kondisi aktual.
                </p>
              )}
            </section>
          )
        })}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        Skor adalah indeks kewaspadaan, bukan persentase peluang kejadian.
      </p>
    </div>
  )
}

function AssistantCharts({ seriesList }) {
  const availableSeries = seriesList.filter((series) => (
    series.dataStatus !== 'error'
    && Array.isArray(series.points)
    && series.points.some((point) => (
      Number.isFinite(point.score) || Number.isFinite(point.rainfallMm)
    ))
  ))
  if (availableSeries.length === 0) return null

  return (
    <div className="mt-4 space-y-3">
      {availableSeries.map((series, index) => {
        const isRainfall = series.unit === 'mm'
        const dataKey = isRainfall ? 'rainfallMm' : 'score'
        const points = series.points.filter((point) => Number.isFinite(point[dataKey]))
        if (points.length === 0) return null
        return (
          <section
            key={`${series.label}-${index}`}
            aria-label={`Grafik ${series.label}`}
            className="min-w-0 ss-card border border-emerald-100 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-900">{series.label}</h4>
                <p className="text-xs text-slate-500">Satuan: {series.unit}</p>
              </div>
              <ChartStatus status={series.dataStatus} />
            </div>
            {series.dataStatus === 'simulation' && (
              <p className="mb-2 text-xs font-medium text-amber-800">
                Grafik memakai data simulasi, bukan kondisi aktual.
              </p>
            )}
            <div className="h-52 min-w-0 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tickFormatter={(value) => value.slice(5)} minTickGap={18} />
                  <YAxis width={48} />
                  <Tooltip
                    labelFormatter={(value) => `Tanggal: ${value}`}
                    formatter={(value) => [`${value} ${series.unit}`, series.label]}
                  />
                  <Line
                    type="monotone"
                    dataKey={dataKey}
                    name={series.label}
                    stroke={isRainfall ? '#0f766e' : '#1d4ed8'}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        )
      })}
    </div>
  )
}

function AssistantRegionRainfallRanking({ rows }) {
  if (!rows.length) return null
  const scoreLabel = (score, level) => (
    Number.isFinite(score) ? `${score}/100 (${level || 'level tidak tersedia'})` : 'Data tidak tersedia'
  )

  return (
    <div className="mt-3 overflow-x-auto ss-panel border border-emerald-100 bg-white">
      <p className="px-4 pt-3 text-xs leading-relaxed text-slate-600">
        mm menunjukkan banyaknya hujan yang terkumpul. Skor adalah indeks kewaspadaan,
        bukan persen peluang; level menunjukkan kelompok indeks.
      </p>
      <table className="min-w-full text-left text-xs sm:text-sm">
        <caption className="px-4 py-3 text-left font-semibold text-emerald-950">
          Lima wilayah teratas menurut akumulasi hujan prakiraan 3 hari
        </caption>
        <thead className="bg-emerald-50 text-emerald-950">
          <tr>
            <th scope="col" className="px-3 py-2">Kabupaten/kota</th>
            <th scope="col" className="px-3 py-2">Hujan 3 hari (mm)</th>
            <th scope="col" className="px-3 py-2">Hujan 7 hari (mm)</th>
            <th scope="col" className="px-3 py-2">Skor banjir</th>
            <th scope="col" className="px-3 py-2">Skor longsor</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-emerald-100">
          {rows.map((row) => (
            <tr key={row.regionCode}>
              <th scope="row" className="whitespace-nowrap px-3 py-2 font-medium">
                {row.regionName}
              </th>
              <td className="px-3 py-2">{row.rainfall3dMm} mm</td>
              <td className="px-3 py-2">
                {Number.isFinite(row.rainfall7dMm) ? `${row.rainfall7dMm} mm` : 'Data tidak tersedia'}
              </td>
              <td className="whitespace-nowrap px-3 py-2">
                {scoreLabel(row.floodScore, row.floodLevel)}
              </td>
              <td className="whitespace-nowrap px-3 py-2">
                {scoreLabel(row.landslideScore, row.landslideLevel)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MessageMetadata({ message }) {
  const regionLabels = [
    ...(message.region ? [message.region] : []),
    ...(message.regions || []),
  ]
  const uniqueRegions = [...new Map(regionLabels.map((region) => [region.code, region])).values()]
  const generatedAt = formatGeneratedAt(message.generatedAt)
  const sourceLabel = {
    gemini: 'Gemini',
    unavailable: 'AI tidak tersedia',
  }[message.answerSource]
  const weatherSources = [...new Set(
    (message.riskFacts || [])
      .map((fact) => fact.weatherSource)
      .filter((source) => typeof source === 'string' && source),
  )]

  if (
    uniqueRegions.length === 0
    && !message.dataStatus
    && !generatedAt
    && !sourceLabel
    && weatherSources.length === 0
    && (!message.hazards || message.hazards.length === 0)
  ) return null

  return (
    <div className="mt-3 flex flex-wrap gap-2 border-t border-emerald-200 pt-3 text-xs text-slate-600">
      {uniqueRegions.map((region) => (
        <span key={region.code} className="ss-btn border border-emerald-100 bg-white px-3 py-1">
          Wilayah: {region.matchedPlace ? `${region.matchedPlace} — ${region.name}` : region.name}
        </span>
      ))}
      {message.hazards?.map((hazard) => (
        <span key={hazard} className="ss-btn border border-emerald-100 bg-white px-3 py-1">
          {HAZARD_LABELS[hazard] || hazard}
        </span>
      ))}
      {message.dataStatus && (
        <span className="ss-btn border border-emerald-100 bg-white px-3 py-1">
          Data: {DATA_STATUS_LABELS[message.dataStatus] || 'Error'}
        </span>
      )}
      {generatedAt && <span className="ss-btn border border-emerald-100 bg-white px-3 py-1">Diperbarui: {generatedAt} WIB</span>}
      {sourceLabel && <span className="ss-btn border border-emerald-100 bg-white px-3 py-1">Sumber jawaban: {sourceLabel}</span>}
      {weatherSources.map((source) => (
        <span key={source} className="ss-btn border border-emerald-100 bg-white px-3 py-1">
          Sumber cuaca: {source}
        </span>
      ))}
    </div>
  )
}

function ReferenceLinks({ references }) {
  if (!references?.length) return null
  return (
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-emerald-200 pt-3 text-xs">
      {references.map((reference) => (
        reference.href.startsWith('/')
          ? (
            <Link
              key={`${reference.href}-${reference.label}`}
              to={reference.href}
              className="font-semibold text-emerald-800 underline underline-offset-2"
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
              className="font-semibold text-emerald-800 underline underline-offset-2"
            >
              {reference.label}
            </a>
          )
      ))}
    </div>
  )
}

function ThinkingIndicator() {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    )
    return () => clearInterval(timer)
  }, [])
  const label = elapsed < 4
    ? 'Asisten sedang berpikir…'
    : elapsed < 12
      ? 'Asisten sedang mencari data SiagaSumut dan sumber web…'
      : 'Masih berusaha menjawab — layanan AI mungkin sedang sibuk, asisten mencoba lagi…'
  return (
    <p
      className="ml-10 flex w-fit items-center gap-2 ss-panel-alt border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
      role="status"
      aria-live="polite"
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-600 opacity-60" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-800" />
      </span>
      {label}
    </p>
  )
}

export default function AssistantPage() {
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState([INITIAL_MESSAGE])
  const [busy, setBusy] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [nextId, setNextId] = useState(1)

  async function submit(event) {
    event.preventDefault()
    const submittedQuestion = question.trim()
    if (!submittedQuestion || busy) return

    const history = messages
      .filter((message) => message.id !== 0)
      .slice(-8)
      .map((message) => ({
        role: message.role,
        content: (message.answer || message.text || '').slice(-1000),
      }))
    const userMessage = { id: nextId, role: 'user', text: submittedQuestion }
    setMessages((current) => [...current, userMessage])
    setNextId((current) => current + 1)
    setQuestion('')
    setRequestError('')
    setBusy(true)

    try {
      const response = await postAssistantChat({
        question: submittedQuestion,
        history,
      })
      setMessages((current) => [
        ...current,
        {
          id: nextId + 1,
          role: 'assistant',
          ...response,
        },
      ])
      setNextId((current) => current + 1)
    } catch {
      setQuestion(submittedQuestion)
      setRequestError('Maaf, saya belum dapat menghubungi layanan Asisten. Coba lagi sebentar lagi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
      <section className="shrink-0 border-b border-emerald-100 bg-white px-4 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center ss-icon bg-emerald-950 text-lime-300">
              <Bot className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-emerald-950 sm:text-2xl">
                Asisten SiagaSumut
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Tanyakan kondisi wilayah, curah hujan, atau langkah keselamatan banjir dan longsor.
              </p>
            </div>
          </div>
          <span className="inline-flex min-h-9 shrink-0 items-center self-start ss-tag border border-emerald-100 bg-emerald-50 px-4 text-xs font-semibold text-slate-600 sm:self-center">
            Skala data: Kabupaten/Kota
          </span>
        </div>
      </section>

      <section
        aria-label="Percakapan asisten"
        aria-live="polite"
        className="min-h-0 flex-1 overflow-y-auto bg-white px-3 py-5 sm:px-6 sm:py-6"
      >
        <div className="mx-auto flex max-w-4xl flex-col gap-5">
          {messages.map((message) => message.role === 'user' ? (
            <div key={message.id} className="flex min-w-0 justify-end">
              <article className="min-w-0 max-w-[min(92%,38rem)] break-words ss-card-alt rounded-br-md bg-emerald-950 px-4 py-3 text-sm text-white shadow-sm sm:px-5">
                <p className="whitespace-pre-wrap leading-relaxed">{message.text}</p>
              </article>
            </div>
          ) : (
            <div key={message.id} className="flex min-w-0 items-end gap-2 sm:gap-3">
              <span className="mb-2 inline-flex h-8 w-8 shrink-0 items-center justify-center ss-icon bg-emerald-950 text-lime-300">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <article className="min-w-0 w-full max-w-[40rem] break-words ss-card rounded-bl-md border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-950 shadow-sm sm:p-6">
                <MarkdownAnswer answer={message.answer || ''} />
                <MessageMetadata message={message} />
                <AssistantScoreCards facts={message.riskFacts || []} />
                <AssistantRegionRainfallRanking rows={message.regionRanking || []} />
                <AssistantCharts seriesList={message.chartData || []} />
                <ReferenceLinks references={message.references} />
              </article>
            </div>
          ))}
          {busy && <ThinkingIndicator />}
        </div>
      </section>

      <section className="shrink-0 border-t border-emerald-100 bg-white px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-4xl">
          {messages.length === 1 && (
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1" aria-label="Contoh pertanyaan">
              {EXAMPLE_QUESTIONS.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setQuestion(example)}
                  className="min-h-11 shrink-0 ss-btn border border-emerald-100 bg-emerald-50 px-4 text-xs font-semibold text-emerald-950 transition hover:bg-lime-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                >
                  {example.length > 58 ? `${example.slice(0, 55)}...` : example}
                </button>
              ))}
            </div>
          )}
          {requestError && (
            <p className="mb-3 text-sm text-red-700" role="alert">
              {requestError}
            </p>
          )}
          <form onSubmit={submit} className="flex items-end gap-2">
            <label htmlFor="assistant-question" className="sr-only">
              Pertanyaan untuk Asisten SiagaSumut
            </label>
            <div className="flex min-w-0 flex-1 items-end gap-2 ss-btn border border-emerald-100 bg-emerald-50 p-1.5 pl-4 shadow-sm transition focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-lime-200">
              <textarea
                id="assistant-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="Tulis pertanyaan atau lanjutkan percakapan..."
                className="min-h-11 min-w-0 flex-1 resize-y ss-panel border-0 bg-transparent px-1 py-2 text-sm text-emerald-950 placeholder:text-slate-600 focus:outline-none focus:ring-0"
              />
              <button
                type="submit"
                disabled={busy || !question.trim()}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 ss-btn bg-lime-300 px-4 text-sm font-bold text-emerald-950 transition hover:bg-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>Kirim</span>
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </section>
    </div>
  )
}
