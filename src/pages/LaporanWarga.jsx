import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { ZoomablePhoto } from '../components/PhotoLightbox'
import {
  getLaporanDinasBackend,
  getDetailLaporanDinas,
  getProfilPelaporDinas,
  retryValidasiAI,
  mulaiPenangananLaporan,
  simpanBuktiPenanganan,
} from '../services/laporanService'
import {
  exportLaporanCSV,
  exportLaporanExcel,
  exportLaporanPDF,
} from '../utils/laporanExport'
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
const KONDISI_OPTIONS = [
  { value: 'baik', label: 'Baik / lampu menyala terang' },
  { value: 'redup', label: 'Redup' },
  { value: 'gelap', label: 'Gelap / lampu belum menyala' },
  { value: 'belum_diketahui', label: 'Belum diketahui' },
]
const BUKTI_ACCEPT = ['image/jpeg', 'image/png', 'image/webp']
const BUKTI_MAX_SIZE = 8 * 1024 * 1024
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
  const iconSize = size === 'modal' ? 26 : size === 'lg' ? 24 : 18
  return (
    <span className={`lw-avatar lw-avatar-${size}`} aria-hidden="true">
      <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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

// Mode penanganan yang sudah tersimpan di backend.
// '' berarti laporan belum masuk proses penanganan.
function getHandlingMode(report) {
  if (!report) return ''
  if (report.status === 'selesai' || report.status_penanganan === 'selesai_ditangani') {
    return 'selesai_ditangani'
  }
  if (
    report.status === 'diproses'
    || report.status_penanganan === 'dalam_penanganan'
    || report.status_penanganan === 'menunggu_verifikasi'
  ) {
    return 'dalam_penanganan'
  }
  return ''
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
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const [exportingFormat, setExportingFormat] = useState('')
  const exportMenuRef = useRef(null)

  // State form penanganan sengaja dipisah dari data detail agar polling 5 detik
  // tidak menghapus isian yang sedang diketik petugas.
  const [handlingChoice, setHandlingChoice] = useState('')
  const [handlingCatatan, setHandlingCatatan] = useState('')
  const [handlingKondisi, setHandlingKondisi] = useState('baik')
  const [handlingFoto, setHandlingFoto] = useState(null)
  const [handlingFotoPreview, setHandlingFotoPreview] = useState('')
  const [handlingError, setHandlingError] = useState('')
  const [savingHandling, setSavingHandling] = useState(false)
  const [savedHandling, setSavedHandling] = useState(null)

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
    setHandlingChoice('')
    setHandlingCatatan('')
    setHandlingKondisi('baik')
    setHandlingFoto(null)
    setHandlingFotoPreview('')
    setHandlingError('')
    setSavedHandling(null)
    loadDetail(id)
  }, [loadDetail])

  const closeDetail = useCallback(() => {
    detailRequestRef.current += 1
    setDetailId('')
    setDetail(null)
    setDetailError('')
    setDetailLoading(false)
    setHandlingChoice('')
    setHandlingCatatan('')
    setHandlingKondisi('baik')
    setHandlingFoto(null)
    setHandlingFotoPreview('')
    setHandlingError('')
    setSavedHandling(null)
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

  useEffect(() => () => {
    if (handlingFotoPreview) URL.revokeObjectURL(handlingFotoPreview)
  }, [handlingFotoPreview])

  useEffect(() => {
    if (!exportMenuOpen) return undefined
    const handleOutside = (event) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target)) {
        setExportMenuOpen(false)
      }
    }
    const handleEsc = (event) => {
      if (event.key === 'Escape') setExportMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [exportMenuOpen])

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

  const handleExportReport = async (format) => {
    setExportMenuOpen(false)
    if (!filteredReports.length) {
      showToast('Tidak ada data laporan sesuai filter untuk diekspor.', 'error')
      return
    }

    const activeFilters = {
      activeTab,
      kategoriLabel: filterKategori === 'Semua' ? 'Semua kategori' : (CATEGORY_LABELS[filterKategori] || filterKategori),
      dateOrder,
      searchQuery,
    }

    setExportingFormat(format)
    try {
      if (format === 'pdf-a4') {
        await exportLaporanPDF({
          reports: filteredReports,
          paperSize: 'a4',
          filters: activeFilters,
          categoryLabels: CATEGORY_LABELS,
        })
        showToast('Laporan PDF A4 berhasil diunduh.')
      } else if (format === 'pdf-f4') {
        await exportLaporanPDF({
          reports: filteredReports,
          paperSize: 'f4',
          filters: activeFilters,
          categoryLabels: CATEGORY_LABELS,
        })
        showToast('Laporan PDF F4 berhasil diunduh.')
      } else if (format === 'xlsx') {
        await exportLaporanExcel({
          reports: filteredReports,
          filters: activeFilters,
          categoryLabels: CATEGORY_LABELS,
        })
        showToast('Laporan Excel (.xlsx) berhasil diunduh.')
      } else if (format === 'csv') {
        exportLaporanCSV({
          reports: filteredReports,
          categoryLabels: CATEGORY_LABELS,
        })
        showToast('Rekap CSV berhasil diunduh.')
      }
    } catch (error) {
      showToast(error?.message || 'Gagal mengekspor laporan.', 'error')
    } finally {
      setExportingFormat('')
    }
  }

  const modalReport = reports.find((item) => item.id_laporan === detailId) || null
  const reportDetail = detail?.laporan || modalReport
  const pelapor = detail?.pelapor || null
  const progress = detail?.progres || []
  const ai = detail?.hasil_validasi_ai || reportDetail?.hasil_validasi_ai || null
  const published = Boolean(reportDetail?.id_artikel || modalReport?.sudah_dipublikasikan || modalReport?.id_artikel)
  const handlingMode = getHandlingMode(reportDetail)
  const selectedHandling = handlingChoice || handlingMode
  const handlingSavedSelesai = Boolean(
    savedHandling
    && savedHandling.id === reportDetail?.id_laporan
    && savedHandling.mode === 'selesai_ditangani',
  )
  const handlingSavedDalam = Boolean(
    savedHandling
    && savedHandling.id === reportDetail?.id_laporan
    && savedHandling.mode === 'dalam_penanganan',
  )

  let handlingBlockedReason = ''
  if (reportDetail) {
    if (published) {
      handlingBlockedReason = 'Laporan sudah dipublikasikan sehingga status penanganan tidak dapat diubah lagi.'
    } else if (reportDetail.status === 'diajukan') {
      handlingBlockedReason = 'Laporan masih menunggu validasi AI. Status penanganan bisa diubah setelah laporan tervalidasi.'
    } else if (reportDetail.status === 'diproses_ai') {
      handlingBlockedReason = 'AI sedang memvalidasi laporan. Tunggu hasil validasi sebelum memulai penanganan.'
    } else if (reportDetail.status === 'ditolak') {
      handlingBlockedReason = 'Laporan dinyatakan tidak valid oleh AI sehingga tidak dapat ditangani.'
    } else if (reportDetail.status === 'gagal_validasi') {
      handlingBlockedReason = 'Validasi AI gagal. Coba ulang validasi terlebih dahulu.'
    } else if (!['diterima', 'diproses', 'selesai'].includes(reportDetail.status)) {
      handlingBlockedReason = 'Status laporan ini belum dapat ditangani.'
    }
  }

  const handlingFinishReady = selectedHandling === 'selesai_ditangani'
    && handlingMode === 'dalam_penanganan'
    && Boolean(handlingFoto)
    && handlingCatatan.trim().length >= 3
    && Boolean(handlingKondisi)
  const handlingCanSave = !savingHandling
    && Boolean(selectedHandling)
    && (selectedHandling === 'selesai_ditangani'
      ? handlingFinishReady
      : handlingMode !== 'dalam_penanganan')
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

  const resetHandlingForm = () => {
    setHandlingChoice('')
    setHandlingCatatan('')
    setHandlingKondisi('baik')
    setHandlingFoto(null)
    setHandlingFotoPreview('')
  }

  const handleHandlingFile = (event) => {
    const file = event.target.files?.[0] || null
    setHandlingError('')
    setHandlingFoto(null)
    setHandlingFotoPreview('')
    if (!file) return
    if (!BUKTI_ACCEPT.includes(file.type)) {
      setHandlingError('Pilih foto JPEG, PNG, atau WebP.')
      event.target.value = ''
      return
    }
    if (file.size > BUKTI_MAX_SIZE) {
      setHandlingError('Ukuran foto maksimal 8 MB.')
      event.target.value = ''
      return
    }
    setHandlingFoto(file)
    setHandlingFotoPreview(URL.createObjectURL(file))
  }

  const handleSaveHandling = async () => {
    if (!reportDetail || savingHandling) return
    if (handlingBlockedReason) {
      setHandlingError(handlingBlockedReason)
      return
    }

    const id = reportDetail.id_laporan
    setHandlingError('')

    if (selectedHandling === 'dalam_penanganan') {
      if (handlingMode === 'dalam_penanganan') return
      setSavingHandling(true)
      setSavedHandling(null)
      try {
        await mulaiPenangananLaporan(id)
        await refreshReports()
        await loadDetail(id)
        resetHandlingForm()
        setSavedHandling({ id, mode: 'dalam_penanganan' })
        showToast('Status "Dalam penanganan" tersimpan. Warga pelapor akan melihat status ini di aplikasi.')
      } catch (error) {
        setHandlingError(error?.message || 'Gagal menyimpan status penanganan.')
      } finally {
        setSavingHandling(false)
      }
      return
    }

    if (selectedHandling === 'selesai_ditangani') {
      if (handlingMode !== 'dalam_penanganan') {
        setHandlingError('Simpan status "Dalam penanganan" terlebih dahulu sebelum menandai laporan selesai ditangani.')
        return
      }
      if (!handlingFoto) {
        setHandlingError('Foto jalan yang sudah dipasangi lampu wajib diunggah.')
        return
      }
      if (handlingCatatan.trim().length < 3) {
        setHandlingError('Catatan penanganan minimal 3 karakter.')
        return
      }
      if (!handlingKondisi) {
        setHandlingError('Pilih kondisi penerangan setelah perbaikan.')
        return
      }

      setSavingHandling(true)
      setSavedHandling(null)
      try {
        const response = await simpanBuktiPenanganan(id, {
          catatanPenanganan: handlingCatatan.trim(),
          kondisiPenerangan: handlingKondisi,
          fotoBukti: handlingFoto,
        })
        const hasil = response?.data
        if (hasil && hasil.selesai === false) {
          setHandlingError(hasil.pesan || response?.message || 'Bukti perbaikan gagal disimpan.')
          return
        }
        await refreshReports()
        await loadDetail(id)
        resetHandlingForm()
        setSavedHandling({ id, mode: 'selesai_ditangani' })
        showToast(hasil?.pesan || response?.message || 'Bukti perbaikan tersimpan. Status laporan menjadi "Selesai ditangani".')
      } catch (error) {
        setHandlingError(error?.message || 'Gagal menyimpan bukti penanganan.')
      } finally {
        setSavingHandling(false)
      }
    }
  }

  return (
    <Layout>
      <main className="laporan-warga-page">
        <section className="laporan-top-header">
          <div className="header-title-block">
            <span className="section-eyebrow">PENGELOLAAN PENGADUAN</span>
            <h1 className="header-main-title">Laporan Warga</h1>
            <p className="header-desc">Daftar laporan warga dari backend. Buka detail untuk melihat foto, hasil validasi AI, mengubah status penanganan, mengunggah bukti perbaikan, dan melihat riwayat progres.</p>
          </div>
          <div className="header-stats-row">
            <div className="stat-box"><span className="stat-label">TOTAL LAPORAN</span><strong className="stat-number">{loading ? '…' : loadError ? '—' : counts.semua}</strong></div>
            <div className="lw-export-dropdown" ref={exportMenuRef}>
              <button
                type="button"
                className="btn-export-rekap lw-export-trigger"
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => setExportMenuOpen((prev) => !prev)}
                disabled={loading || !!loadError || !filteredReports.length || Boolean(exportingFormat)}
              >
                <span>{exportingFormat ? 'Menyiapkan dokumen…' : 'Ekspor Laporan'}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {exportMenuOpen && (
                <div className="lw-export-menu" role="menu" aria-label="Pilihan format ekspor laporan">
                  <button type="button" role="menuitem" className="lw-export-item" onClick={() => handleExportReport('pdf-a4')}>
                    <strong>Unduh PDF A4</strong>
                    <span>Dokumen resmi 210 × 297 mm</span>
                  </button>
                  <button type="button" role="menuitem" className="lw-export-item" onClick={() => handleExportReport('pdf-f4')}>
                    <strong>Unduh PDF F4</strong>
                    <span>Dokumen resmi 215 × 330 mm</span>
                  </button>
                  <button type="button" role="menuitem" className="lw-export-item" onClick={() => handleExportReport('xlsx')}>
                    <strong>Unduh Excel (.xlsx)</strong>
                    <span>Header beku, filter aktif &amp; format tanggal</span>
                  </button>
                  <button type="button" role="menuitem" className="lw-export-item" onClick={() => handleExportReport('csv')}>
                    <strong>Unduh CSV (.csv)</strong>
                    <span>Format teks untuk pertukaran data</span>
                  </button>
                </div>
              )}
            </div>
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

                  <section className="validation-panel lw-handling-panel">
                    <h3>Status penanganan</h3>
                    <div className="handling-status">
                      <span>Status saat ini</span>
                      <strong>
                        {HANDLING_LABELS[reportDetail.status_penanganan]
                          || (handlingMode === 'dalam_penanganan' ? 'Dalam penanganan' : handlingMode === 'selesai_ditangani' ? 'Selesai ditangani' : 'Belum dimulai')}
                      </strong>
                    </div>

                    {handlingMode === 'selesai_ditangani' || handlingSavedSelesai ? (
                      <div className="lw-handling-done">
                        <strong>Perbaikan selesai ditangani</strong>
                        <p>
                          Status dan foto bukti sudah dikirim ke aplikasi warga. Lanjutkan ke Publikasi Progres untuk
                          menerbitkan artikel perbaikan.
                        </p>
                        <button type="button" className="btn-primary" onClick={openProgressPage}>
                          {published ? 'Lihat Publikasi' : 'Lanjut ke Publikasi Progres'}
                        </button>
                      </div>
                    ) : handlingBlockedReason ? (
                      <p className="lw-handling-blocked" role="status">{handlingBlockedReason}</p>
                    ) : (
                      <div className="lw-handling-form">
                        <label htmlFor="lw-handling-select">Ubah status penanganan</label>
                        <select
                          id="lw-handling-select"
                          value={selectedHandling}
                          onChange={(event) => {
                            setHandlingChoice(event.target.value)
                            setHandlingError('')
                          }}
                          disabled={savingHandling}
                        >
                          <option value="" disabled>Pilih status penanganan</option>
                          <option value="dalam_penanganan">Dalam penanganan</option>
                          <option value="selesai_ditangani">Selesai ditangani</option>
                        </select>

                        {selectedHandling === 'dalam_penanganan' && handlingMode !== 'dalam_penanganan' && (
                          <p className="lw-handling-hint">
                            Simpan pilihan ini untuk memulai penanganan. Warga pelapor akan melihat status
                            <strong> Dalam Penanganan</strong> di aplikasi.
                          </p>
                        )}

                        {selectedHandling === 'selesai_ditangani' && handlingMode !== 'dalam_penanganan' && (
                          <p className="lw-handling-hint lw-handling-hint-warn">
                            Simpan status <strong>Dalam penanganan</strong> terlebih dahulu sebelum menandai laporan
                            selesai ditangani.
                          </p>
                        )}

                        {selectedHandling === 'selesai_ditangani' && handlingMode === 'dalam_penanganan' && (
                          <div className="lw-handling-evidence">
                            <label htmlFor="lw-handling-foto">
                              Foto jalan yang sudah dipasangi lampu <span className="lw-required">*</span>
                            </label>
                            <input
                              id="lw-handling-foto"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={handleHandlingFile}
                              disabled={savingHandling}
                            />
                            <small>JPEG/PNG/WebP, maksimal 8 MB. Foto ini tampil di status pelaporan warga.</small>
                            {handlingFotoPreview && (
                              <div className="lw-handling-preview">
                                <img src={handlingFotoPreview} alt="Pratinjau foto bukti perbaikan" />
                              </div>
                            )}

                            <label htmlFor="lw-handling-catatan">
                              Catatan penanganan <span className="lw-required">*</span>
                            </label>
                            <textarea
                              id="lw-handling-catatan"
                              rows="3"
                              maxLength={1000}
                              value={handlingCatatan}
                              onChange={(event) => {
                                setHandlingCatatan(event.target.value)
                                setHandlingError('')
                              }}
                              placeholder="Contoh: Lampu PJU diganti dan dinyalakan. Jalan sudah terang kembali."
                              disabled={savingHandling}
                            />

                            <label htmlFor="lw-handling-kondisi">
                              Kondisi penerangan setelah perbaikan <span className="lw-required">*</span>
                            </label>
                            <select
                              id="lw-handling-kondisi"
                              value={handlingKondisi}
                              onChange={(event) => {
                                setHandlingKondisi(event.target.value)
                                setHandlingError('')
                              }}
                              disabled={savingHandling}
                            >
                              {KONDISI_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>{option.label}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        {selectedHandling === 'selesai_ditangani' && handlingMode === 'dalam_penanganan' && !handlingFinishReady && (
                          <p className="lw-handling-hint">
                            Lengkapi foto bukti, catatan penanganan, dan kondisi penerangan agar tombol simpan aktif.
                          </p>
                        )}

                        {handlingError && <p className="lw-handling-error" role="alert">{handlingError}</p>}

                        {selectedHandling && (
                          <div className="lw-handling-actions">
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={handleSaveHandling}
                              disabled={!handlingCanSave}
                            >
                              {savingHandling ? 'Menyimpan…' : 'Simpan perubahan'}
                            </button>
                          </div>
                        )}

                        {handlingSavedDalam && selectedHandling === 'dalam_penanganan' && (
                          <p className="lw-handling-saved" role="status">
                            Status <strong>Dalam penanganan</strong> tersimpan. Pilih <strong>Selesai ditangani</strong>
                            {' '}setelah perbaikan selesai untuk mengunggah foto bukti.
                          </p>
                        )}
                      </div>
                    )}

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
                    {(handlingMode === 'selesai_ditangani' || handlingSavedSelesai) && (
                      <button type="button" className="btn-primary" onClick={openProgressPage}>
                        {published ? 'Lihat Publikasi' : 'Lanjut ke Publikasi Progres'}
                      </button>
                    )}
                    {handlingBlockedReason && !published && (
                      <p className="lw-action-note">{handlingBlockedReason}</p>
                    )}
                    <button type="button" className="btn-sec-action" onClick={closeDetail}>Tutup</button>
                  </footer>
                  <p className="lw-action-note">Status penanganan dan foto bukti disimpan langsung ke backend serta tampil di aplikasi warga.</p>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {pelaporModal && (
          <div className="lw-modal lw-pelapor-modal" role="dialog" aria-modal="true" aria-labelledby="lw-pelapor-modal-title" onClick={closePelaporModal}>
            <div className="lw-modal-card lw-pelapor-modal-card" onClick={(event) => event.stopPropagation()}>
              <header className="lw-modal-header">
                <div className="lw-pelapor-identity">
                  <UserIconBadge size="modal" />
                  <div className="lw-pelapor-header-text">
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
                  <dl className="report-facts lw-pelapor-modal-facts">
                    <div><dt>Nama lengkap</dt><dd>{pelaporProfile.nama?.trim() || 'Tidak tersedia'}</dd></div>
                    <div><dt>ID warga</dt><dd>{pelaporProfile.id_warga ?? pelaporModal.id_warga ?? 'Tidak tersedia'}</dd></div>
                    <div><dt>Email</dt><dd>{pelaporProfile.email?.trim() || 'Tidak tersedia'}</dd></div>
                    <div><dt>Nomor telepon</dt><dd>{pelaporProfile.nomor_telepon?.trim() || 'Tidak tersedia'}</dd></div>
                    <div><dt>Tanggal pendaftaran akun</dt><dd>{pelaporProfile.created_at ? formatDate(pelaporProfile.created_at) : 'Tidak tersedia'}</dd></div>
                  </dl>
                ) : (
                  <p className="empty-state">Data profil pelapor tidak tersedia di database.</p>
                )}
              </div>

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
        )}

        {notification && <div className={`toast-notification toast-${notification.type}`} role="status">{notification.message}</div>}
      </main>
    </Layout>
  )
}

export default LaporanWarga
