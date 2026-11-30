import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import SafeImage from '../components/SafeImage'
import { getLaporanDinasBackend, publikasikanPerbaikan } from '../services/laporanService'
import { getArtikelJalan, hapusArtikelJalan } from '../services/artikelService'
import '../css/PublikasiProgres.css'

const CATEGORY_LABELS = {
  pju_mati_total: 'PJU mati total',
  pju_redup_kedip: 'PJU redup / kedip',
  tiang_roboh_rusak: 'Tiang roboh / rusak',
  belum_ada_jaringan: 'Belum ada jaringan PJU',
  lainnya: 'Lainnya',
  PJU_MATI: 'PJU mati',
  PJU_RUSAK: 'PJU rusak',
  PJU_TIDAK_ADA: 'PJU tidak tersedia',
  LAINNYA: 'Lainnya',
}

const LIGHTING_LABELS = {
  gelap: 'Gelap / bermasalah',
  redup: 'Redup',
  baik: 'Baik',
  belum_diketahui: 'Belum diketahui',
}

function formatDate(value) {
  if (!value) return 'Waktu tidak tersedia'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Waktu tidak tersedia'
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function isFinished(report) {
  return report?.status === 'selesai' || report?.status_penanganan === 'selesai_ditangani'
}

function isPublished(report) {
  return Boolean(report?.sudah_dipublikasikan || report?.id_artikel)
}

function buildJudul(report) {
  const lokasi = (report?.keterangan_lokasi || '').trim()
  const judul = lokasi
    ? `Perbaikan Penerangan Jalan di ${lokasi}`
    : 'Perbaikan Penerangan Jalan'
  return judul.slice(0, 150)
}

function buildIsi(report) {
  const parts = []
  if (report?.catatan_penanganan) parts.push(report.catatan_penanganan.trim())
  if (report?.deskripsi) parts.push(`Laporan warga: ${report.deskripsi.trim()}`)
  parts.push(
    'Penerangan jalan sudah diperbaiki oleh Dishub Indramayu. ' +
      'Foto sebelum dan sesudah perbaikan dilampirkan pada artikel ini.',
  )
  return parts.join('\n\n')
}

/* ===================== Tab 1: siap dipublikasikan ===================== */
function SiapPublikasiTab({ initialId, onPublished }) {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [judul, setJudul] = useState('')
  const [isi, setIsi] = useState('')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getLaporanDinasBackend()
      .then((data) => {
        if (!active) return
        const rows = (Array.isArray(data) ? data : []).filter(
          (item) => isFinished(item) && !isPublished(item) && item.foto_bukti_url,
        )
        setReports(rows)
        setLoadError('')
      })
      .catch((error) => {
        if (active) setLoadError(error?.message || 'Laporan gagal dimuat dari backend.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const selected = useMemo(() => {
    if (!reports.length) return null
    return reports.find((item) => item.id_laporan === selectedId)
      || reports.find((item) => item.id_laporan === initialId)
      || reports[0]
  }, [reports, selectedId, initialId])

  useEffect(() => {
    setSelectedId((prev) => {
      if (prev && reports.some((item) => item.id_laporan === prev)) return prev
      if (initialId && reports.some((item) => item.id_laporan === initialId)) return initialId
      return reports[0]?.id_laporan || ''
    })
  }, [reports, initialId])

  useEffect(() => {
    if (!selected) return
    setJudul(buildJudul(selected))
    setIsi(buildIsi(selected))
    setNotice('')
    setFormError('')
    // Prefill hanya saat laporan terpilih berubah.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id_laporan])

  const judulValid = judul.trim().length >= 5 && judul.trim().length <= 150
  const isiValid = isi.trim().length >= 20 && isi.trim().length <= 5000
  const canSubmit = Boolean(selected) && judulValid && isiValid && !saving

  const submit = async (event) => {
    event.preventDefault()
    if (!selected || !canSubmit) return
    setSaving(true)
    setNotice('')
    setFormError('')
    try {
      await publikasikanPerbaikan(selected.id_laporan, {
        judul: judul.trim(),
        isi: isi.trim(),
      })
      setReports((prev) => prev.filter((item) => item.id_laporan !== selected.id_laporan))
      setSelectedId('')
      setNotice('Artikel perbaikan berhasil diterbitkan dan notifikasi sudah dikirim ke seluruh warga.')
      onPublished?.()
    } catch (error) {
      setFormError(error?.message || 'Artikel perbaikan gagal diterbitkan.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="pp-empty">Memuat laporan yang siap dipublikasikan…</div>
  if (loadError) return <div className="pp-empty" role="alert"><p>{loadError}</p></div>
  if (!reports.length) {
    return (
      <div className="pp-empty">
        Belum ada laporan yang siap dipublikasikan. Selesaikan penanganan dan unggah foto bukti di halaman Laporan Warga.
      </div>
    )
  }

  return (
    <div className="pp-split">
      <ul className="pp-list" aria-label="Laporan siap dipublikasikan">
        {reports.map((report) => (
          <li key={report.id_laporan}>
            <button
              type="button"
              className="pp-item"
              aria-current={selected?.id_laporan === report.id_laporan}
              onClick={() => setSelectedId(report.id_laporan)}
            >
              <i className="pp-dot pp-tone-selesai" />
              <span className="pp-item-text">
                <strong>{report.keterangan_lokasi || 'Lokasi tidak tersedia'}</strong>
                <span>{CATEGORY_LABELS[report.kategori] || report.kategori} · {report.id_laporan}</span>
                <span>Selesai ditangani · {formatDate(report.tanggal_penanganan || report.updated_at)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <section className="pp-detail" aria-labelledby="pp-publish-title">
        {selected ? (
          <>
            <header className="pp-detail-head">
              <div className="pp-detail-tags">
                <span className="pp-badge pp-tone-selesai">Siap dipublikasikan</span>
                <span className="pp-id">{selected.id_laporan}</span>
              </div>
              <h2 id="pp-publish-title">{selected.keterangan_lokasi || 'Lokasi tidak tersedia'}</h2>
              <p>{selected.deskripsi || 'Deskripsi tidak tersedia'}</p>
            </header>

            <div className="pp-photos">
              <figure>
                <figcaption>Foto sebelum · jalan gelap</figcaption>
                {selected.foto
                  ? <SafeImage src={selected.foto} alt={`Foto sebelum ${selected.id_laporan}`} fallback="Foto sebelum tidak tersedia" />
                  : <p className="pp-note">Tidak ada foto sebelum.</p>}
              </figure>
              <figure>
                <figcaption>Foto sesudah · lampu terang</figcaption>
                {selected.foto_bukti_url
                  ? <SafeImage src={selected.foto_bukti_url} alt={`Foto sesudah ${selected.id_laporan}`} fallback="Foto sesudah tidak tersedia" />
                  : <p className="pp-note">Belum ada foto sesudah.</p>}
              </figure>
            </div>

            <dl className="pp-facts">
              <div><dt>Kategori</dt><dd>{CATEGORY_LABELS[selected.kategori] || selected.kategori}</dd></div>
              <div><dt>Kondisi penerangan</dt><dd>{LIGHTING_LABELS[selected.kondisi_penerangan] || 'Belum diketahui'}</dd></div>
              <div><dt>Catatan perbaikan</dt><dd>{selected.catatan_penanganan || 'Belum ada catatan.'}</dd></div>
            </dl>

            <form className="pp-form pp-panel" onSubmit={submit}>
              <h3>Susun artikel perbaikan</h3>
              <label htmlFor="pp-judul">Judul artikel</label>
              <input
                id="pp-judul"
                className="pp-input"
                value={judul}
                onChange={(event) => setJudul(event.target.value)}
                maxLength={150}
                required
              />
              <label htmlFor="pp-isi">Keterangan lengkap</label>
              <textarea
                id="pp-isi"
                className="pp-input"
                rows="6"
                value={isi}
                onChange={(event) => setIsi(event.target.value)}
                maxLength={5000}
                required
              />
              <small>Minimal 20 karakter. Foto sebelum dan sesudah otomatis diambil dari laporan.</small>
              {!judulValid && <small className="pp-note-error">Judul minimal 5 karakter.</small>}
              {!isiValid && <small className="pp-note-error">Keterangan minimal 20 karakter.</small>}
              {formError && <p className="pp-note pp-note-error" role="alert">{formError}</p>}
              {notice && <p className="pp-note pp-note-success" role="status">{notice}</p>}
              <div className="pp-actions">
                <button type="submit" className="pp-btn pp-btn-primary" disabled={!canSubmit}>
                  {saving ? 'Menerbitkan…' : 'Terbitkan artikel perbaikan'}
                </button>
              </div>
            </form>
          </>
        ) : <div className="pp-empty">Pilih laporan dari daftar.</div>}
      </section>
    </div>
  )
}

/* ===================== Tab 2: artikel terbit ===================== */
function ArtikelTerbitTab({ refreshKey }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getArtikelJalan()
      .then((data) => {
        if (!active) return
        setItems(Array.isArray(data) ? data : [])
        setLoadError('')
      })
      .catch((error) => {
        if (active) setLoadError(error?.message || 'Artikel perbaikan gagal dimuat.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey])

  const sorted = useMemo(
    () => [...items].sort(
      (a, b) => (new Date(b.tanggal_terbit).getTime() || 0) - (new Date(a.tanggal_terbit).getTime() || 0),
    ),
    [items],
  )

  const remove = async (item) => {
    if (!window.confirm(`Hapus artikel "${item.judul}"? Artikel akan hilang dari aplikasi warga.`)) return
    setNotice('')
    try {
      await hapusArtikelJalan(item.id_artikel)
      setItems((prev) => prev.filter((row) => row.id_artikel !== item.id_artikel))
    } catch (error) {
      setNotice(error?.message || 'Artikel gagal dihapus.')
    }
  }

  if (loading) return <div className="pp-empty">Memuat artikel perbaikan…</div>
  if (loadError) return <div className="pp-empty" role="alert"><p>{loadError}</p></div>
  if (!sorted.length) return <div className="pp-empty">Belum ada artikel perbaikan yang terbit.</div>

  return (
    <>
      {notice && <p className="pp-note pp-note-error" role="alert">{notice}</p>}
      <div className="pp-articles">
        {sorted.map((item) => (
          <article key={item.id_artikel} className="pp-article">
            <div className="pp-article-meta">
              <span className="pp-badge pp-tone-selesai">Perbaikan Dishub</span>
              <time>{formatDate(item.tanggal_terbit)}</time>
            </div>
            <div className="pp-photos">
              <figure>
                <figcaption>Sebelum</figcaption>
                {item.gambar_sebelum
                  ? <SafeImage src={item.gambar_sebelum} alt={`Foto sebelum ${item.judul}`} fallback="Foto sebelum tidak tersedia" />
                  : <p className="pp-note">Tidak tersedia.</p>}
              </figure>
              <figure>
                <figcaption>Sesudah</figcaption>
                {item.gambar
                  ? <SafeImage src={item.gambar} alt={`Foto sesudah ${item.judul}`} fallback="Foto sesudah tidak tersedia" />
                  : <p className="pp-note">Tidak tersedia.</p>}
              </figure>
            </div>
            <h2>{item.judul}</h2>
            {item.lokasi && <p className="pp-article-loc">{item.lokasi}</p>}
            <p className="pp-article-body">{item.isi}</p>
            <div className="pp-actions">
              <span className="pp-id">Laporan: {item.id_laporan || '—'}</span>
              <button type="button" className="pp-btn pp-btn-danger" onClick={() => remove(item)}>Hapus</button>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

/* ===================== Halaman ===================== */
function PublikasiProgres() {
  const [searchParams] = useSearchParams()
  const initialId = searchParams.get('laporan') || ''
  const [tab, setTab] = useState('siap')
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <Layout>
      <main className="pp-page">
        <header className="pp-header">
          <h1>Publikasi Progres</h1>
          <p>Terbitkan artikel perbaikan dari laporan yang sudah selesai ditangani, lalu pantau artikel yang tampil di aplikasi warga.</p>
        </header>

        <div className="pp-tabs" role="tablist" aria-label="Bagian publikasi">
          <button type="button" role="tab" aria-selected={tab === 'siap'} className="pp-tab" onClick={() => setTab('siap')}>Siap dipublikasikan</button>
          <button type="button" role="tab" aria-selected={tab === 'terbit'} className="pp-tab" onClick={() => setTab('terbit')}>Artikel terbit</button>
        </div>

        {tab === 'siap'
          ? (
            <SiapPublikasiTab
              initialId={initialId}
              onPublished={() => setRefreshKey((key) => key + 1)}
            />
          )
          : <ArtikelTerbitTab refreshKey={refreshKey} />}
      </main>
    </Layout>
  )
}

export default PublikasiProgres
