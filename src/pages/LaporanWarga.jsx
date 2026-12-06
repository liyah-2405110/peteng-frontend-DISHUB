import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { ZoomablePhoto } from '../components/PhotoLightbox'
import {
  getLaporanDinasBackend,
  getDetailLaporanDinas,
  getProfilPelaporDinas,
  retryValidasiAI,
} from '../services/laporanService'
import '../css/LaporanWarga.css'

const STATUS_LABELS = {
  diajukan: 'Menunggu divalidasi AI',
  diproses_ai: 'AI sedang memvalidasi',
  diterima: 'Tervalidasi AI',
  ditolak: 'Laporan tidak valid',
  gagal_validasi: 'Validasi gagal',
  diproses: 'Dalam penanganan',
  selesai: 'Selesai ditangani',
}
const CATEGORY_LABELS = {
  pju_mati_total: 'PJU mati total',
  pju_redup_kedip: 'PJU redup / kedip',
  tiang_roboh_rusak: 'Tiang roboh / rusak',
  belum_ada_jaringan: 'Belum ada jaringan PJU',
  lainnya: 'Lainnya',
  // Nilai lama (data demo/laporan sebelumnya).
  PJU_MATI: 'PJU mati',
  PJU_RUSAK: 'PJU rusak',
  PJU_TIDAK_ADA: 'PJU tidak tersedia',
  LAINNYA: 'Lainnya',
}
const CATEGORY_OPTIONS = [
  ['pju_mati_total', 'PJU mati total'],
  ['pju_redup_kedip', 'PJU redup / kedip'],
  ['tiang_roboh_rusak', 'Tiang roboh / rusak'],
  ['belum_ada_jaringan', 'Belum ada jaringan PJU'],
  ['lainnya', 'Lainnya'],
]
const HANDLING_LABELS = {
  perlu_penanganan: 'Perlu penanganan',
  dalam_penanganan: 'Dalam penanganan',
  menunggu_verifikasi: 'Dalam penanganan',
  selesai_ditangani: 'Selesai ditangani',
}
const LIGHTING_LABELS = {
  gelap: 'Gelap / lampu tidak berfungsi',
  redup: 'Redup',
  baik: 'Baik',
  terang: 'Terang',
  belum_diketahui: 'Belum diketahui',
}
const AI_PHOTO_STATUS_LABELS = {
  layak_dinilai: 'Layak dinilai',
  tidak_layak_dinilai: 'Tidak layak dinilai',
  bukan_foto_jalan: 'Bukan foto jalan',
}
const FILTER_TABS = [
  { value: 'Semua', label: 'Semua' },
  { value: 'ai', label: 'Menunggu divalidasi AI' },
  { value: 'diproses', label: 'Dalam penanganan' },
  { value: 'selesai', label: 'Selesai ditangani' },
  { value: 'ditolak', label: 'Laporan tidak valid' },
  { value: 'gagal_validasi', label: 'Validasi gagal' },
]

function formatDate(value) {
  if (!value) return 'Waktu tidak tersedia'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Waktu tidak tersedia' : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function formatConfidence(value) {
  if (value === null || value === undefined || value === '') return 'Tidak tersedia'
  const number = Number(value)
  if (!Number.isFinite(number)) return String(value)
  return number <= 1 ? `${(number * 100).toFixed(1)}%` : `${number.toFixed(1)}%`
}

function getOperationalStatusBadge(report) {
  const status = report?.status || ''
  const handling = report?.status_penanganan || ''
  if (status === 'selesai' || handling === 'selesai_ditangani') {
    return { label: 'Selesai ditangani', tone: 'status-selesai' }
  }
  if (status === 'diproses' || handling === 'dalam_penanganan' || handling === 'menunggu_verifikasi') {
    return { label: 'Dalam penanganan', tone: 'status-diproses' }
  }
  if (status === 'diterima' || handling === 'perlu_penanganan') {
    return { label: 'Perlu penanganan', tone: 'status-diterima' }
  }
  if (status === 'diajukan') {
    return { label: 'Menunggu divalidasi AI', tone: 'status-diajukan' }
  }
  if (status === 'diproses_ai') {
    return { label: 'AI sedang memvalidasi', tone: 'status-diproses_ai' }
  }
  if (status === 'ditolak') {
    return { label: 'Laporan tidak valid', tone: 'status-ditolak' }
  }
  if (status === 'gagal_validasi') {
    return { label: 'Validasi gagal', tone: 'status-gagal_validasi' }
  }
  return { label: STATUS_LABELS[status] || status || '—', tone: `status-${status || 'unknown'}` }
}

function UserIconBadge({ size = 'sm' }) {
  return (
    <span className={`lw-avatar lw-avatar-${size}`} aria-hidden="true">
      <svg width={size === 'lg' ? 24 : 18} height={size === 'lg' ? 24 : 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    </span>
  )
}

function aiPhotoStatusLabel(value) {
  if (!value) return 'Tidak tersedia'
  return AI_PHOTO_STATUS_LABELS[value] || value
}

function aiLightingLabel(value) {
  if (!value) return 'Tidak tersedia'
  return LIGHTING_LABELS[String(value).toLowerCase()] || value
}

// Aksi yang tersedia di halaman ini hanya navigasi ke Publikasi Progres.
// Form penanganan tidak ditampilkan di Laporan Warga.
function getHandlingAction(report, published) {
  if (!report) return null
  if (report.status === 'diterima') {
    return { label: 'Mulai Penanganan', tone: 'primary' }
  }
  if (report.status === 'diproses') {
    return { label: 'Lanjutkan Penanganan', tone: 'primary' }
  }
  if (report.status === 'selesai' || report.status_penanganan === 'selesai_ditangani') {
    return {
      label: published ? 'Lihat Publikasi' : 'Publikasikan Perbaikan',
      tone: published ? 'secondary' : 'primary',
    }
  }
  return null
}

function LaporanWarga() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const laporanParam = searchParams.get('laporan') || ''
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [detailId, setDetailId] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const [showPelapor, setShowPelapor] = useState(true)
  const detailRequestRef = useRef(0)
  const [pelaporModal, setPelaporModal] = useState(null)
  const [pelaporProfile, setPelaporProfile] = useState(null)
  const [pelaporLoading, setPelaporLoading] = useState(false)
  const [pelaporError, setPelaporError] = useState('')
  const pelaporRequestRef = useRef(0)
  const [activeTab, setActiveTab] = useState('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [filterKategori, setFilterKategori] = useState('Semua')
  const [dateOrder, setDateOrder] = useState('newest')
  const [notification, setNotification] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const showToast = useCallback((message, type = 'success') => {
    setNotification({ message, type })
    window.setTimeout(() => setNotification(null), 4500)
  }, [])

  const refreshReports = useCallback(async () => {
    const result = await getLaporanDinasBackend()
    const rows = Array.isArray(result) ? result : []
    setReports(rows)
    setLoadError('')
    return rows
  }, [])

  const loadDetail = useCallback(async (id) => {
    if (!id) return
    const requestId = detailRequestRef.current + 1
    detailRequestRef.current = requestId
    setDetailLoading(true)
    setDetailError('')
    try {
      const data = await getDetailLaporanDinas(id)
      if (requestId === detailRequestRef.current) {
        setDetail(data)
      }
    } catch (error) {
      if (requestId === detailRequestRef.current) {
        setDetailError(error.message || 'Detail laporan gagal dimuat.')
      }
    } finally {
      if (requestId === detailRequestRef.current) {
        setDetailLoading(false)
      }
    }
  }, [])

  const openDetail = useCallback((id) => {
    if (!id) return
    setDetailId(id)
    setDetail(null)
    setDetailError('')
    setShowPelapor(true)
    loadDetail(id)
  }, [loadDetail])

  const closeDetail = useCallback(() => {
    detailRequestRef.current += 1
    setDetailId('')
    setDetail(null)
    setDetailError('')
    setDetailLoading(false)
  }, [])

  const loadPelaporModal = useCallback(async (idWarga) => {
    if (!idWarga || Number(idWarga) <= 0) {
      setPelaporLoading(false)
      setPelaporError('ID warga pada laporan ini tidak tersedia.')
      return
    }
    const requestId = pelaporRequestRef.current + 1
    pelaporRequestRef.current = requestId
    setPelaporLoading(true)
    setPelaporError('')
    try {
      const data = await getProfilPelaporDinas(idWarga)
      if (requestId === pelaporRequestRef.current) {
        setPelaporProfile(data || null)
      }
    } catch (error) {
      if (requestId === pelaporRequestRef.current) {
        setPelaporError(error?.message || 'Profil pelapor gagal dimuat.')
      }
    } finally {
      if (requestId === pelaporRequestRef.current) {
        setPelaporLoading(false)
      }
    }
  }, [])

  const openPelaporModal = useCallback((report) => {
    if (!report) return
    const idWarga = report.pelapor?.id_warga || report.id_warga
    setPelaporModal({
      id_laporan: report.id_laporan,
      nomor_laporan: report.nomor_laporan || report.id_laporan,
      id_warga: idWarga,
      nama: report.pelapor?.nama || '',
    })
    setPelaporProfile(null)
    setPelaporError('')
    loadPelaporModal(idWarga)
  }, [loadPelaporModal])

  const closePelaporModal = useCallback(() => {
    pelaporRequestRef.current += 1
    setPelaporModal(null)
    setPelaporProfile(null)
    setPelaporError('')
    setPelaporLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    getLaporanDinasBackend()
      .then((result) => {
        if (!active) return
        const rows = Array.isArray(result) ? result : []
        setReports(rows)
        if (laporanParam && rows.some((item) => item.id_laporan === laporanParam)) {
          openDetail(laporanParam)
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message || 'Data laporan gagal dimuat dari backend.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [laporanParam, openDetail])

  // Validasi dimulai otomatis oleh backend setelah laporan tersimpan.
  // Dashboard hanya menyegarkan daftar dan detail yang sedang dibuka.
  useEffect(() => {
    const timer = window.setInterval(() => {
      refreshReports().catch((error) => setLoadError(error.message))
      if (detailId) loadDetail(detailId)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [refreshReports, loadDetail, detailId])

  // Kunci scroll dan dukung tombol Escape selama modal detail atau modal profil pelapor terbuka.
  useEffect(() => {
    if (!detailId && !pelaporModal) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (pelaporModal) closePelaporModal()
        else closeDetail()
      }
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [detailId, pelaporModal, closeDetail, closePelaporModal])

  const counts = useMemo(() => ({
    semua: reports.length,
    ai: reports.filter((item) => ['diajukan', 'diproses_ai'].includes(item.status)).length,
    diproses: reports.filter((item) => item.status === 'diproses').length,
    selesai: reports.filter((item) => item.status === 'selesai').length,
    ditolak: reports.filter((item) => item.status === 'ditolak').length,
  }), [reports])

  const filteredReports = useMemo(() => reports.filter((item) => {
    if (activeTab === 'ai' && !['diajukan', 'diproses_ai'].includes(item.status)) return false
    if (activeTab !== 'Semua' && activeTab !== 'ai' && item.status !== activeTab) return false
    if (filterKategori !== 'Semua' && item.kategori !== filterKategori) return false
    const q = searchQuery.trim().toLocaleLowerCase()
    const searchable = [item.nomor_laporan, item.id_laporan, item.keterangan_lokasi, item.deskripsi].filter(Boolean).join(' ').toLocaleLowerCase()
    return !q || searchable.includes(q)
  }).sort((a, b) => {
    const diff = new Date(a.tanggal_laporan).getTime() - new Date(b.tanggal_laporan).getTime()
    return dateOrder === 'newest' ? -diff : diff
  }), [reports, activeTab, filterKategori, searchQuery, dateOrder])

  const handleRetryValidation = async () => {
    const current = detail?.laporan || reports.find((item) => item.id_laporan === detailId)
    if (!current || current.status !== 'gagal_validasi') return
    setActionLoading(true)
    try {
      await retryValidasiAI(current.id_laporan)
      await refreshReports()
      await loadDetail(current.id_laporan)
      showToast('Percobaan ulang validasi selesai.')
    } catch (error) {
      showToast(error.message || 'Retry validasi gagal.', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const handleExport = () => {
    const rows = [
      ['Nomor laporan', 'Lokasi', 'Kategori', 'Status', 'Status penanganan', 'Tanggal laporan', 'Latitude', 'Longitude'],
      ...filteredReports.map((item) => [item.nomor_laporan || item.id_laporan, item.keterangan_lokasi, item.kategori, item.status, item.status_penanganan, item.tanggal_laporan, item.latitude, item.longitude]),
    ]
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
    link.download = `rekap-laporan-peteng-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const modalReport = reports.find((item) => item.id_laporan === detailId) || null
  const reportDetail = detail?.laporan || modalReport
  const pelapor = detail?.pelapor || null
  const progress = detail?.progres || []
  const ai = detail?.hasil_validasi_ai || reportDetail?.hasil_validasi_ai || null
  const published = Boolean(reportDetail?.id_artikel || modalReport?.sudah_dipublikasikan || modalReport?.id_artikel)
  const handlingAction = getHandlingAction(reportDetail, published)
  const canRetry = reportDetail?.status === 'gagal_validasi'
  const evidenceSource = reportDetail?.foto_bukti_url
    || reportDetail?.foto_bukti
    || modalReport?.foto_bukti_url
    || modalReport?.foto_bukti
    || ''

  const openProgressPage = () => {
    if (!reportDetail?.id_laporan) return
    navigate(`/publikasi-progres?laporan=${encodeURIComponent(reportDetail.id_laporan)}`)
  }

  return (
    <Layout>
      <main className="laporan-warga-page">
        <section className="laporan-top-header">
          <div className="header-title-block">
            <span className="section-eyebrow">PENGELOLAAN PENGADUAN</span>
            <h1 className="header-main-title">Laporan Warga</h1>
            <p className="header-desc">Daftar laporan warga dari backend. Buka detail untuk melihat foto, hasil validasi AI, status, dan riwayat progres. Penanganan dilakukan di halaman Publikasi Progres.</p>
          </div>
          <div className="header-stats-row">
            <div className="stat-box"><span className="stat-label">TOTAL LAPORAN</span><strong className="stat-number">{loading ? '…' : loadError ? '—' : counts.semua}</strong></div>
            <button type="button" className="btn-export-rekap" onClick={handleExport} disabled={loading || !!loadError || !reports.length}>Unduh rekap CSV</button>
            <button type="button" className="btn-export-rekap" onClick={() => { setLoading(true); refreshReports().catch((e) => setLoadError(e.message)).finally(() => setLoading(false)) }}>Muat ulang</button>
          </div>
        </section>

        <section className="metric-cards-grid report-stats-grid">
          {[['MENUNGGU DIVALIDASI AI', counts.ai], ['DALAM PENANGANAN', counts.diproses], ['SELESAI DITANGANI', counts.selesai], ['LAPORAN TIDAK VALID', counts.ditolak]].map(([label, value]) => (
            <div className="metric-card" key={label}><span className="metric-label">{label}</span><strong className="metric-main-value">{loading ? '…' : value}</strong></div>
          ))}
        </section>

        <section className="report-list-panel">
          <div className="report-list-toolbar">
            <input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari nomor laporan, lokasi, atau deskripsi" aria-label="Cari laporan" />
            <select value={filterKategori} onChange={(e) => setFilterKategori(e.target.value)} aria-label="Filter kategori">
              <option value="Semua">Semua kategori</option>
              {CATEGORY_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <select value={dateOrder} onChange={(e) => setDateOrder(e.target.value)} aria-label="Urutan tanggal">
              <option value="newest">Terbaru</option><option value="oldest">Terlama</option>
            </select>
          </div>
          <div className="publication-tabs report-filter-tabs" role="tablist" aria-label="Filter status laporan">
            {FILTER_TABS.map((tab) => <button type="button" key={tab.value} className={`publication-tab ${activeTab === tab.value ? 'active' : ''}`} onClick={() => setActiveTab(tab.value)}>{tab.label}</button>)}
          </div>

          {loading ? <p className="empty-state">Memuat laporan dari backend…</p>
            : loadError ? <div className="error-state" role="alert">{loadError}<button type="button" onClick={() => { setLoading(true); refreshReports().catch((e) => setLoadError(e.message)).finally(() => setLoading(false)) }}>Coba lagi</button></div>
              : filteredReports.length === 0 ? <p className="empty-state">Belum ada laporan untuk filter ini.</p>
                : <div className="table-responsive"><table className="queue-table">
                  <thead><tr><th>Profil Pelapor</th><th>Nomor Laporan</th><th>Lokasi</th><th>Kategori</th><th>Tanggal</th><th>Status</th><th>Aksi</th></tr></thead>
                  <tbody>{filteredReports.map((item) => {
                    const badge = getOperationalStatusBadge(item)
                    const rowPelapor = item.pelapor || (item.id_warga ? { id_warga: item.id_warga, nama: '' } : null)
                    const reporterName = rowPelapor?.nama?.trim() || 'Nama tidak tersedia'
                    return (
                      <tr key={item.id_laporan} className="queue-row">
                        <td className="lw-avatar-cell">
                          <button
                            type="button"
                            className="lw-pelapor-cell-btn"
                            onClick={() => openPelaporModal(item)}
                            title={`Lihat profil pelapor: ${reporterName}`}
                          >
                            <UserIconBadge size="sm" />
                            <span className="lw-pelapor-cell-name">{reporterName}</span>
                          </button>
                        </td>
                        <td>{item.nomor_laporan || item.id_laporan}</td>
                        <td>{item.keterangan_lokasi || 'Lokasi tidak tersedia'}</td>
                        <td>{CATEGORY_LABELS[item.kategori] || item.kategori || '—'}</td>
                        <td>{formatDate(item.tanggal_laporan)}</td>
                        <td>
                          <span className={`status-pill ${badge.tone}`}>{badge.label}</span>
                        </td>
                        <td>
                          <button type="button" className="btn-detail-laporan" onClick={() => openDetail(item.id_laporan)}>Lihat Detail</button>
                        </td>
                      </tr>
                    )
                  })}</tbody>
                </table></div>}
        </section>

        {detailId && (
          <div className="lw-modal" role="dialog" aria-modal="true" aria-labelledby="lw-detail-title" onClick={closeDetail}>
            <div className="lw-modal-card" onClick={(event) => event.stopPropagation()}>
              <header className="lw-modal-header">
                <div>
                  <span className="section-eyebrow">DETAIL LAPORAN</span>
                  <h2 id="lw-detail-title" className="detail-ticket-id">{reportDetail?.nomor_laporan || reportDetail?.id_laporan || 'Memuat…'}</h2>
                  <p className="detail-road-title">{reportDetail?.keterangan_lokasi || 'Lokasi tidak tersedia'}</p>
                </div>
                <button type="button" className="lw-modal-close" onClick={closeDetail} aria-label="Tutup detail laporan">×</button>
              </header>

              {detailLoading && !reportDetail ? <p className="empty-state">Memuat detail laporan…</p> : null}
              {detailError ? <div className="error-state" role="alert">{detailError}<button type="button" onClick={() => loadDetail(detailId)}>Coba lagi</button></div> : null}

              {reportDetail ? (
                <div className="lw-modal-body">
                  <div className="lw-detail-status-row">
                    <span className={`status-pill status-${reportDetail.status || 'unknown'}`}>{STATUS_LABELS[reportDetail.status] || reportDetail.status || '—'}</span>
                    {reportDetail.status_penanganan && <span className="lw-handling-pill">{HANDLING_LABELS[reportDetail.status_penanganan] || reportDetail.status_penanganan}</span>}
                  </div>

                  <dl className="report-facts">
                    <div><dt>Status validasi laporan</dt><dd>{STATUS_LABELS[reportDetail.status] || reportDetail.status || 'Tidak tersedia'}</dd></div>
                    <div><dt>Status penanganan</dt><dd>{HANDLING_LABELS[reportDetail.status_penanganan] || reportDetail.status_penanganan || 'Belum tersedia'}</dd></div>
                    <div><dt>Kategori</dt><dd>{CATEGORY_LABELS[reportDetail.kategori] || reportDetail.kategori || 'Tidak tersedia'}</dd></div>
                    <div><dt>Tanggal laporan</dt><dd>{formatDate(reportDetail.tanggal_laporan)}</dd></div>
                    <div><dt>Lokasi</dt><dd>{reportDetail.keterangan_lokasi || 'Lokasi tidak tersedia'}</dd></div>
                    <div><dt>Koordinat</dt><dd>{reportDetail.latitude ?? '—'}, {reportDetail.longitude ?? '—'}</dd></div>
                    <div><dt>Deskripsi</dt><dd>{reportDetail.deskripsi || 'Deskripsi tidak tersedia'}</dd></div>
                    <div><dt>Kondisi penerangan (AI awal)</dt><dd>{aiLightingLabel(ai?.analisis_ai?.lighting_class) !== 'Tidak tersedia' ? aiLightingLabel(ai?.analisis_ai?.lighting_class) : LIGHTING_LABELS[String(reportDetail.kondisi_penerangan || '').toLowerCase()] || 'Belum diketahui'}</dd></div>
                  </dl>

                  <section className="lw-pelapor-card" aria-label="Profil Pelapor">
                    <div className="lw-pelapor-head">
                      <div className="lw-pelapor-identity">
                        <UserIconBadge size="lg" />
                        <div>
                          <h3>Profil Pelapor</h3>
                          <p>{pelapor?.nama?.trim() || 'Identitas warga pengirim laporan'}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="lw-pelapor-toggle"
                        aria-expanded={showPelapor}
                        onClick={() => setShowPelapor((prev) => !prev)}
                      >
                        {showPelapor ? 'Tutup profil' : 'Buka profil'}
                      </button>
                    </div>
                    {showPelapor && (
                      detailLoading && !detail ? (
                        <p className="lw-pelapor-note">Memuat profil pelapor…</p>
                      ) : pelapor ? (
                        <dl className="report-facts lw-pelapor-facts">
                          <div><dt>Nama lengkap</dt><dd>{pelapor.nama?.trim() || 'Tidak tersedia'}</dd></div>
                          <div><dt>ID warga</dt><dd>{pelapor.id_warga ?? reportDetail.id_warga ?? 'Tidak tersedia'}</dd></div>
                          <div><dt>Email</dt><dd>{pelapor.email?.trim() || 'Tidak tersedia'}</dd></div>
                          <div><dt>Nomor telepon</dt><dd>{pelapor.nomor_telepon?.trim() || 'Tidak tersedia'}</dd></div>
                          <div><dt>Tanggal pendaftaran akun</dt><dd>{pelapor.created_at ? formatDate(pelapor.created_at) : 'Tidak tersedia'}</dd></div>
                        </dl>
                      ) : (
                        <p className="lw-pelapor-note">Data profil pelapor tidak tersedia di database.</p>
                      )
                    )}
                  </section>

                  <section className="lw-photo-section">
                    <h3>Foto laporan dan bukti</h3>
                    <div className="lw-photo-grid">
                      <figure>
                        <figcaption>Foto laporan awal</figcaption>
                        <ZoomablePhoto
                          src={reportDetail.foto || modalReport?.foto || ''}
                          alt={`Foto laporan ${reportDetail.nomor_laporan || reportDetail.id_laporan}`}
                          fallback="Foto laporan tidak tersedia"
                          className="lw-detail-photo"
                        />
                      </figure>
                      <figure>
                        <figcaption>Foto bukti perbaikan</figcaption>
                        <ZoomablePhoto
                          src={evidenceSource}
                          alt={`Foto bukti perbaikan ${reportDetail.nomor_laporan || reportDetail.id_laporan}`}
                          fallback="Foto bukti perbaikan belum tersedia"
                          className="lw-detail-photo"
                        />
                      </figure>
                    </div>
                  </section>

                  <section className="validation-panel">
                    <h3>Hasil validasi AI</h3>
                    {['diajukan', 'diproses_ai'].includes(reportDetail.status) && (
                      <p role="status">{reportDetail.status === 'diajukan' ? 'Laporan tersimpan; menunggu validasi AI.' : 'Backend sedang memvalidasi foto laporan.'}</p>
                    )}
                    {canRetry && (
                      <div className="lw-retry-box">
                        <p role="alert">Validasi teknis gagal. Laporan belum diterima atau ditolak berdasarkan hasil AI.</p>
                        <button type="button" className="btn-primary" disabled={actionLoading} onClick={handleRetryValidation}>
                          {actionLoading ? 'Mencoba ulang…' : 'Coba ulang validasi'}
                        </button>
                      </div>
                    )}
                    {ai ? (
                      <dl className="report-facts">
                        <div><dt>Hasil validasi</dt><dd>{ai.hasil_validasi || 'Tidak tersedia'}</dd></div>
                        <div><dt>Status foto AI</dt><dd>{aiPhotoStatusLabel(ai.analisis_ai?.photo_status)}</dd></div>
                        <div><dt>Kelas pencahayaan AI</dt><dd>{aiLightingLabel(ai.analisis_ai?.lighting_class)}</dd></div>
                        <div><dt>Confidence</dt><dd>{formatConfidence(ai.analisis_ai?.confidence ?? ai.cnn_confidence)}</dd></div>
                        <div><dt>Model</dt><dd>{ai.analisis_ai?.model_version || ai.model_version || 'Tidak tersedia'}</dd></div>
                        <div><dt>Pesan analisis</dt><dd>{ai.analisis_ai?.pesan || ai.catatan || 'Tidak tersedia'}</dd></div>
                      </dl>
                    ) : (
                      <p>Hasil validasi AI belum tersedia pada detail laporan ini.</p>
                    )}
                  </section>

                  <section className="validation-panel">
                    <h3>Status penanganan</h3>
                    <div className="handling-status"><span>Status penanganan</span><strong>{HANDLING_LABELS[reportDetail.status_penanganan] || 'Belum tersedia'}</strong></div>
                    {reportDetail.catatan_penanganan && <div className="handling-note-view"><strong>Catatan penanganan</strong><p>{reportDetail.catatan_penanganan}</p></div>}
                    {progress.length > 0 ? (
                      <div className="report-progress-history">
                        <h4>Riwayat progres</h4>
                        {progress.map((item) => (
                          <article key={item.id_progres}>
                            <strong>{item.judul}</strong>
                            <p>{item.deskripsi}</p>
                            <small>{formatDate(item.tanggal_progres || item.created_at)}</small>
                          </article>
                        ))}
                      </div>
                    ) : <p>Belum ada riwayat progres.</p>}
                  </section>

                  <footer className="lw-modal-actions">
                    {handlingAction ? (
                      <button type="button" className={handlingAction.tone === 'primary' ? 'btn-primary' : 'btn-sec-action'} onClick={openProgressPage}>
                        {handlingAction.label}
                      </button>
                    ) : (
                      <p className="lw-action-note">
                        {reportDetail.status === 'ditolak'
                          ? 'Laporan dinyatakan tidak valid oleh AI sehingga tidak dapat ditangani.'
                          : reportDetail.status === 'gagal_validasi'
                            ? 'Validasi AI belum berhasil. Coba ulang validasi terlebih dahulu.'
                            : 'Tindakan penanganan belum tersedia untuk status laporan ini.'}
                      </p>
                    )}
                    <button type="button" className="btn-sec-action" onClick={closeDetail}>Tutup</button>
                  </footer>
                  <p className="lw-action-note">Form penanganan, unggah bukti, dan publikasi artikel dilakukan di halaman Publikasi Progres.</p>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {pelaporModal && (
          <div className="lw-modal" role="dialog" aria-modal="true" aria-labelledby="lw-pelapor-modal-title" onClick={closePelaporModal}>
            <div className="lw-modal-card lw-pelapor-modal-card" onClick={(event) => event.stopPropagation()}>
              <header className="lw-modal-header">
                <div className="lw-pelapor-identity">
                  <UserIconBadge size="lg" />
                  <div>
                    <span className="section-eyebrow">PROFIL PELAPOR</span>
                    <h2 id="lw-pelapor-modal-title" className="detail-ticket-id">
                      {pelaporProfile?.nama?.trim() || pelaporModal.nama?.trim() || 'Nama tidak tersedia'}
                    </h2>
                    <p className="detail-road-title">
                      Laporan terkait: {pelaporModal.nomor_laporan}
                    </p>
                  </div>
                </div>
                <button type="button" className="lw-modal-close" onClick={closePelaporModal} aria-label="Tutup profil pelapor">×</button>
              </header>

              <div className="lw-modal-body">
                {pelaporLoading ? (
                  <p className="empty-state">Memuat profil pelapor dari database…</p>
                ) : pelaporError ? (
                  <div className="error-state" role="alert">
                    {pelaporError}
                    {pelaporModal.id_warga > 0 && (
                      <button type="button" onClick={() => loadPelaporModal(pelaporModal.id_warga)}>Coba lagi</button>
                    )}
                  </div>
                ) : pelaporProfile ? (
                  <dl className="report-facts">
                    <div><dt>Nama lengkap</dt><dd>{pelaporProfile.nama?.trim() || 'Tidak tersedia'}</dd></div>
                    <div><dt>ID warga</dt><dd>{pelaporProfile.id_warga ?? pelaporModal.id_warga ?? 'Tidak tersedia'}</dd></div>
                    <div><dt>Email</dt><dd>{pelaporProfile.email?.trim() || 'Tidak tersedia'}</dd></div>
                    <div><dt>Nomor telepon</dt><dd>{pelaporProfile.nomor_telepon?.trim() || 'Tidak tersedia'}</dd></div>
                    <div><dt>Tanggal pendaftaran akun</dt><dd>{pelaporProfile.created_at ? formatDate(pelaporProfile.created_at) : 'Tidak tersedia'}</dd></div>
                  </dl>
                ) : (
                  <p className="empty-state">Data profil pelapor tidak tersedia di database.</p>
                )}

                <footer className="lw-modal-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      const targetId = pelaporModal.id_laporan
                      closePelaporModal()
                      openDetail(targetId)
                    }}
                  >
                    Lihat Detail Laporan
                  </button>
                  <button type="button" className="btn-sec-action" onClick={closePelaporModal}>Tutup</button>
                </footer>
              </div>
            </div>
          </div>
        )}

        {notification && <div className={`toast-notification toast-${notification.type}`} role="status">{notification.message}</div>}
      </main>
    </Layout>
  )
}

export default LaporanWarga
