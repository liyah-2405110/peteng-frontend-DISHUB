import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { useNavigate } from 'react-router-dom'
import SafeImage from '../components/SafeImage'
import Layout from '../components/Layout'
import { getLaporanDinasBackend } from '../services/laporanService'
import 'leaflet/dist/leaflet.css'
import '../css/MonitoringPeta.css'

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

const CATEGORY_FILTER_OPTIONS = [
  ['pju_mati_total', 'PJU mati total'],
  ['pju_redup_kedip', 'PJU redup / kedip'],
  ['tiang_roboh_rusak', 'Tiang roboh / rusak'],
  ['belum_ada_jaringan', 'Belum ada jaringan PJU'],
  ['lainnya', 'Lainnya'],
]

const STATUS_LABELS = {
  diajukan: 'Menunggu validasi AI',
  diproses_ai: 'Validasi AI',
  diterima: 'Perlu penanganan',
  perlu_penanganan: 'Perlu penanganan',
  ditolak: 'Tidak valid',
  gagal_validasi: 'Validasi gagal',
  diproses: 'Dalam penanganan',
  dalam_penanganan: 'Dalam penanganan',
  menunggu_verifikasi: 'Dalam penanganan',
  selesai: 'Selesai ditangani',
  selesai_ditangani: 'Selesai ditangani',
}

const DONE_STATUSES = ['selesai', 'selesai_ditangani']
const HANDLING_STATUSES = ['diproses', 'dalam_penanganan', 'menunggu_verifikasi']
const PENDING_STATUSES = ['diajukan', 'diproses_ai', 'diterima', 'perlu_penanganan']
const REJECTED_STATUSES = ['ditolak', 'gagal_validasi']

const LIGHTING_LABELS = {
  dark: 'Gelap / lampu mati',
  dim: 'Lampu redup',
  bright: 'Lampu terang / baik',
  unknown: 'Belum diketahui',
}

const LIGHTING_COLORS = {
  dark: '#ef4444',
  dim: '#f97316',
  bright: '#10b981',
  unknown: '#94a3b8',
}

// Pusat peta cadangan (Indramayu) hanya dipakai saat belum ada koordinat laporan valid
const DEFAULT_CENTER = [-6.3264, 108.32]
const DEFAULT_MAP_ZOOM = 14
const MIN_MAP_ZOOM = 10
const MAX_MAP_ZOOM = 19

const ELIGIBLE_DISHUB_STATUSES = ['diterima', 'diproses', 'selesai']

const UPDATE_STATUS_OPTIONS = [
  { value: 'perlu_penanganan', label: 'Perlu penanganan' },
  { value: 'diproses', label: 'Dalam penanganan' },
  { value: 'selesai', label: 'Selesai ditangani' },
]

function isDishubEligible(report) {
  if (!report || !ELIGIBLE_DISHUB_STATUSES.includes(report.status)) return false
  const aiStatus = String(report?.hasil_validasi_ai?.hasil_validasi || '').trim().toLowerCase()
  if (aiStatus === 'tidak_valid') return false
  return true
}

function getLightingCondition(report) {
  // Warna marker dan indikator kondisi penerangan pada peta selalu berasal dari
  // hasil analisis AI awal (lighting_class atau tingkat_kegelapan_ai),
  // bukan dari status penanganan maupun kondisi pasca-perbaikan.
  const aiVal = report?.hasil_validasi_ai
  if (!aiVal) return 'unknown'

  const map = {
    gelap: 'dark',
    dark: 'dark',
    redup: 'dim',
    dim: 'dim',
    terang: 'bright',
    bright: 'bright',
    baik: 'bright',
    cerah: 'bright',
  }

  // 1) Prioritas utama: lighting_class dari analisis AI awal.
  const aiLighting = String(aiVal?.analisis_ai?.lighting_class || '').trim().toLowerCase()
  if (map[aiLighting]) return map[aiLighting]

  // 2) Fallback hasil AI: tingkat_kegelapan_ai (1 terang, 2 redup, 3 gelap).
  const level = aiVal?.tingkat_kegelapan_ai
  if (level === 1) return 'bright'
  if (level === 2) return 'dim'
  if (level === 3) return 'dark'

  return 'unknown'
}

function hasCoordinates(report) {
  if (report.latitude === null || report.latitude === undefined || report.latitude === '') return false
  if (report.longitude === null || report.longitude === undefined || report.longitude === '') return false
  const lat = Number(report.latitude)
  const lng = Number(report.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false
  // Tolak koordinat 0,0 (null island) yang bukan lokasi laporan sebenarnya.
  if (lat === 0 && lng === 0) return false
  return true
}

// Kelompokkan laporan yang koordinatnya berdekatan (<= ~5 meter) agar marker
// yang bertumpuk tetap dapat dibedakan dan diakses satu per satu.
const MARKER_PROXIMITY = 0.00005

function markerPosition(lat, lng, index, total) {
  if (total <= 1) return [lat, lng]
  // Sebar marker yang bertumpuk pada lingkaran kecil (~20 meter) agar semua terlihat.
  const angle = (2 * Math.PI * index) / total
  const radius = 0.00018
  return [lat + radius * Math.cos(angle), lng + radius * Math.sin(angle)]
}

function buildMarkerPositions(reports) {
  const positions = new Map()
  const groups = []
  reports.forEach((report) => {
    const lat = Number(report.latitude)
    const lng = Number(report.longitude)
    let group = groups.find((item) => (
      Math.abs(item.lat - lat) <= MARKER_PROXIMITY
      && Math.abs(item.lng - lng) <= MARKER_PROXIMITY
    ))
    if (!group) {
      group = { lat, lng, items: [] }
      groups.push(group)
    }
    group.items.push(report)
  })
  groups.forEach((group) => {
    group.items.forEach((report, index) => {
      positions.set(
        report.id_laporan,
        markerPosition(Number(report.latitude), Number(report.longitude), index, group.items.length),
      )
    })
  })
  return positions
}

function getStatusKey(report) {
  return report?.status_penanganan || report?.status || ''
}

function getStatusLabel(report) {
  return STATUS_LABELS[getStatusKey(report)] || 'Belum ditangani'
}

function getStatusTone(report) {
  const penanganan = report?.status_penanganan || ''
  const status = report?.status || ''
  if (DONE_STATUSES.includes(penanganan) || DONE_STATUSES.includes(status)) return 'green'
  if (HANDLING_STATUSES.includes(penanganan) || HANDLING_STATUSES.includes(status)) return 'blue'
  if (REJECTED_STATUSES.includes(status)) return 'red'
  if (PENDING_STATUSES.includes(penanganan) || PENDING_STATUSES.includes(status)) return 'slate'
  return 'muted'
}

function formatDate(value) {
  if (!value) return 'Tidak tersedia'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Tidak tersedia' : date.toLocaleString('id-ID')
}

function buildGoogleMapsDirectionsUrl(report) {
  if (!report || !hasCoordinates(report)) return ''
  const lat = Number(report.latitude)
  const lng = Number(report.longitude)
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`
}

function createMarkerIcon(condition, selected) {
  const color = LIGHTING_COLORS[condition] || LIGHTING_COLORS.unknown
  return L.divIcon({
    className: 'peteng-leaflet-marker',
    html: `<span class="map-marker-dot ${selected ? 'map-marker-selected' : ''}" style="--marker-color:${color}"></span>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

// Pindahkan peta ke laporan terpilih saat dipilih dari daftar laporan.
function MapFocus({ report, focusTick, zoom = 16 }) {
  const map = useMap()
  useEffect(() => {
    if (!report || !focusTick || !hasCoordinates(report)) return
    const lat = Number(report.latitude)
    const lng = Number(report.longitude)
    map.flyTo([lat, lng], Math.max(map.getZoom(), zoom), { duration: 0.45 })
  }, [report, focusTick, map, zoom])
  return null
}

// Sesuaikan area peta otomatis sekali saat daftar koordinat awal dari backend dimuat.
function MapAutoFit({ reports }) {
  const map = useMap()
  const fittedRef = useRef(false)

  useEffect(() => {
    if (fittedRef.current || !reports.length) return
    const points = reports.map((item) => [Number(item.latitude), Number(item.longitude)])
    if (points.length === 1) {
      map.setView(points[0], 16)
    } else {
      map.fitBounds(points, { padding: [44, 44], maxZoom: 16 })
    }
    fittedRef.current = true
  }, [reports, map])

  return null
}

// Pastikan Leaflet menghitung ulang ukuran saat layout grid berubah (responsif)
function MapResizer() {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(container)
    return () => observer.disconnect()
  }, [map])
  return null
}

// Pantau tingkat zoom basemap OpenStreetMap untuk ditampilkan pada header peta.
function MapZoomTracker({ onZoomChange }) {
  const map = useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
  })

  useEffect(() => {
    onZoomChange(map.getZoom())
  }, [map, onZoomChange])

  return null
}

function MonitoringPeta() {
  const navigate = useNavigate()
  const [backendReports, setBackendReports] = useState([])
  const [backendState, setBackendState] = useState('loading')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [selectedReportId, setSelectedReportId] = useState('')
  const [focusTick, setFocusTick] = useState(0)
  const [categoryFilter, setCategoryFilter] = useState('Semua')
  const [statusFilter, setStatusFilter] = useState('Semua')
  const [lightingFilter, setLightingFilter] = useState('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [tilesFailed, setTilesFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [routeError, setRouteError] = useState('')
  const [mapZoom, setMapZoom] = useState(DEFAULT_MAP_ZOOM)

  useEffect(() => {
    let active = true
    getLaporanDinasBackend()
      .then((reports) => {
        if (!active) return
        setBackendReports(Array.isArray(reports) ? reports : [])
        setBackendState(Array.isArray(reports) ? (reports.length ? 'data' : 'empty') : 'unavailable')
        setLastUpdated(new Date())
      })
      .catch((error) => {
        console.error('Gagal memuat laporan untuk monitoring peta:', error)
        if (active) setBackendState('error')
      })
    return () => { active = false }
  }, [])

  const reports = useMemo(
    () => backendReports.filter(isDishubEligible),
    [backendReports],
  )
  const filteredReports = useMemo(() => reports.filter((report) => {
    if (categoryFilter !== 'Semua') {
      const cat = String(report.kategori || '').toLowerCase()
      const matchesLegacy = (
        (categoryFilter === 'pju_mati_total' && cat === 'pju_mati')
        || (categoryFilter === 'tiang_roboh_rusak' && cat === 'pju_rusak')
        || (categoryFilter === 'belum_ada_jaringan' && cat === 'pju_tidak_ada')
      )
      if (report.kategori !== categoryFilter && !matchesLegacy) return false
    }
    if (statusFilter !== 'Semua') {
      const group = statusFilter === 'selesai'
        ? DONE_STATUSES
        : statusFilter === 'perlu_penanganan'
          ? ['diterima', 'perlu_penanganan']
          : HANDLING_STATUSES
      if (!group.includes(report.status) && !group.includes(report.status_penanganan)) return false
    }
    if (lightingFilter !== 'Semua') {
      if (getLightingCondition(report) !== lightingFilter) return false
    }
    const keyword = searchQuery.trim().toLocaleLowerCase()
    if (keyword) {
      const searchable = [report.nomor_laporan, report.id_laporan, report.keterangan_lokasi, report.deskripsi]
        .filter(Boolean).join(' ').toLocaleLowerCase()
      if (!searchable.includes(keyword)) return false
    }
    return true
  }), [reports, categoryFilter, statusFilter, lightingFilter, searchQuery])

  const coordinateReports = useMemo(
    () => filteredReports.filter(hasCoordinates),
    [filteredReports],
  )
  const markerPositions = useMemo(
    () => buildMarkerPositions(coordinateReports),
    [coordinateReports],
  )
  const selectedReport = filteredReports.find((report) => report.id_laporan === selectedReportId)
    || coordinateReports[0]
    || filteredReports[0]
    || null
  const focusedReport = focusTick > 0 ? selectedReport : null
  const mapCenter = selectedReport && hasCoordinates(selectedReport)
    ? selectedReport
    : coordinateReports[0]
  const center = mapCenter
    ? [Number(mapCenter.latitude), Number(mapCenter.longitude)]
    : DEFAULT_CENTER
  const state = backendState

  const countStatus = (statuses) => coordinateReports.filter((report) => (
    statuses.includes(report.status) || statuses.includes(report.status_penanganan)
  )).length
  const lightingCounts = useMemo(() => {
    const counts = { dark: 0, dim: 0, bright: 0, unknown: 0 }
    coordinateReports.forEach((report) => { counts[getLightingCondition(report)] += 1 })
    return counts
  }, [coordinateReports])
  const darkCount = lightingCounts.dark
  const excludedByAiCount = Math.max(0, backendReports.length - reports.length)
  const missingCoordsCount = Math.max(0, filteredReports.length - coordinateReports.length)

  const mapStateLabel = state === 'error'
    ? 'Data backend gagal dimuat'
    : state === 'empty'
      ? 'Belum ada laporan dari backend'
      : state === 'loading'
        ? 'Memuat data backend...'
        : 'DATA BACKEND'

  const selectReport = (report, { focusMap = false } = {}) => {
    setSelectedReportId(report.id_laporan)
    setRouteError('')
    setCopied(false)
    if (focusMap) {
      setFocusTick((prev) => prev + 1)
    }
  }

  const handleNavigateToLocation = (targetReport) => {
    const url = buildGoogleMapsDirectionsUrl(targetReport)
    if (!url) {
      setRouteError('Rute tidak dapat dibuat karena koordinat laporan tidak tersedia atau tidak valid.')
      return
    }
    setRouteError('')
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const copyCoordinates = async () => {
    if (!selectedReport || !hasCoordinates(selectedReport)) return
    try {
      await navigator.clipboard.writeText(`${selectedReport.latitude}, ${selectedReport.longitude}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (error) {
      console.error('Gagal menyalin koordinat:', error)
    }
  }

  return (
    <Layout onSearch={setSearchQuery} searchPlaceholder="Cari ID laporan atau lokasi...">
      <div className="monitoringpeta-container">
        <section className="monitoringpeta-page-heading">
          <div>
            <span className="section-eyebrow">PEMETAAN LAPORAN AREA RAWAN GELAP</span>
            <h1>Monitoring Peta</h1>
            <p>Warna marker menunjukkan hasil analisis kondisi penerangan AI awal, terpisah dari status penanganan petugas.</p>
          </div>
        </section>

        <div className="monitoringpeta-source-banner" role="status">
          <strong>{mapStateLabel}</strong>
          <span>
            {state === 'error'
              ? 'Kegagalan memuat API berbeda dari kondisi data kosong.'
              : 'Hanya laporan yang diterima dari API backend yang ditampilkan.'}
          </span>
        </div>

        <section className="status-summary-bar monitoringpeta-map-filters">
          <div className="category-filter-select">
            <div className="map-filter-field">
              <label className="select-label" htmlFor="map-category-filter">Kategori</label>
              <select id="map-category-filter" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="dark-select">
                <option value="Semua">Semua kategori</option>
                {CATEGORY_FILTER_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            <div className="map-filter-field">
              <label className="select-label" htmlFor="map-status-filter">Status penanganan</label>
              <select id="map-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="dark-select">
                <option value="Semua">Semua status</option>
                {UPDATE_STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </div>
            <div className="map-filter-field">
              <label className="select-label" htmlFor="map-light-filter">Kondisi penerangan</label>
              <select id="map-light-filter" value={lightingFilter} onChange={(e) => setLightingFilter(e.target.value)} className="dark-select">
                <option value="Semua">Semua kondisi</option>
                {Object.entries(LIGHTING_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
          </div>
        </section>

        <section className="metric-cards-grid">
          {[
            ['TITIK GELAP AKTIF', darkCount, 'lokasi gelap berdasarkan analisis AI awal pada peta'],
            ['LAPORAN DI PETA', coordinateReports.length, 'laporan tervalidasi AI berkoordinat sesuai filter'],
            ['DALAM PENANGANAN', countStatus(HANDLING_STATUSES), 'laporan pada peta yang sedang ditangani petugas'],
            ['SELESAI DITANGANI', countStatus(DONE_STATUSES), 'laporan pada peta yang telah selesai ditangani'],
          ].map(([label, count, note]) => (
            <div className="metric-card" key={label}>
              <div className="metric-card-top"><span className="metric-label">{label}</span></div>
              <div className="metric-main-value"><span className="number">{state === 'loading' ? '...' : state === 'error' ? '—' : count}</span><span className="unit">laporan</span></div>
              <div className="metric-subtext text-muted"><span>{note}</span></div>
            </div>
          ))}
        </section>

        {/* ===== PETA FULL WIDTH ===== */}
        <section className="radar-map-card">
          <div className="radar-header">
            <div className="radar-title-group">
              <h2 className="radar-title">Peta lokasi laporan</h2>
              <span className="radar-static-badge">BACKEND</span>
            </div>
            <span className="map-layer-note">
              Zoom {mapZoom}/{MAX_MAP_ZOOM} · Basemap: OpenStreetMap · Klik marker untuk detail
            </span>
          </div>

          <div className="map-toolbar" aria-label="Legenda warna marker kondisi penerangan">
            {Object.entries(LIGHTING_LABELS).map(([key, label]) => (
              <span className="map-toolbar-pill" key={key}>
                <i style={{ backgroundColor: LIGHTING_COLORS[key] }} />
                {label}
                <b>{lightingCounts[key]}</b>
              </span>
            ))}
          </div>

          {tilesFailed && <p className="map-network-warning" role="status">Tile peta tidak dapat dimuat. Periksa koneksi internet; marker laporan tetap tersedia.</p>}

          <div className="leaflet-map-shell">
            <MapContainer center={center} zoom={DEFAULT_MAP_ZOOM} minZoom={MIN_MAP_ZOOM} maxZoom={MAX_MAP_ZOOM} scrollWheelZoom zoomControl>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                maxNativeZoom={MAX_MAP_ZOOM}
                maxZoom={MAX_MAP_ZOOM}
                eventHandlers={{
                  tileload: () => setTilesFailed(false),
                  tileerror: () => setTilesFailed(true),
                }}
              />
              <MapResizer />
              <MapAutoFit reports={coordinateReports} />
              <MapFocus report={focusedReport} focusTick={focusTick} />
              <MapZoomTracker onZoomChange={setMapZoom} />
              {coordinateReports.map((report) => {
                const condition = getLightingCondition(report)
                const position = markerPositions.get(report.id_laporan)
                  || [Number(report.latitude), Number(report.longitude)]
                const isSelected = selectedReport?.id_laporan === report.id_laporan
                const statusLabel = getStatusLabel(report)
                const statusTone = getStatusTone(report)
                const afterSrc = report.foto_bukti_url || report.foto_bukti || ''
                return (
                  <Marker
                    key={report.id_laporan}
                    position={position}
                    icon={createMarkerIcon(condition, isSelected)}
                    zIndexOffset={isSelected ? 1000 : 0}
                    eventHandlers={{ click: () => selectReport(report, { focusMap: false }) }}
                  >
                    <Popup maxWidth={300} autoPan autoPanPadding={[28, 28]}>
                      <div className="map-popup-card">
                        <strong className="map-popup-id">{report.nomor_laporan || report.id_laporan}</strong>
                        <p className="map-popup-loc">{report.keterangan_lokasi || 'Lokasi tidak tersedia'}</p>
                        <div className="map-popup-meta">
                          <span><b>Kategori:</b> {CATEGORY_LABELS[report.kategori] || report.kategori || 'Kategori tidak tersedia'}</span>
                          <span>
                            <b>Penerangan (AI):</b>{' '}
                            <span className="map-popup-light">
                              <i style={{ backgroundColor: LIGHTING_COLORS[condition] }} />
                              {LIGHTING_LABELS[condition] || 'Belum diketahui'}
                            </span>
                          </span>
                          <span>
                            <b>Status:</b>{' '}
                            <span className={`handling-badge tone-${statusTone}`}>{statusLabel}</span>
                          </span>
                          <span>
                            <b>Koordinat:</b> {Number(report.latitude)}, {Number(report.longitude)}
                          </span>
                        </div>
                        {(report.foto || afterSrc) && (
                          <div className="map-popup-photos">
                            {report.foto && (
                              <figure>
                                <figcaption>Sebelum</figcaption>
                                <SafeImage
                                  src={report.foto}
                                  alt={`Foto sebelum ${report.nomor_laporan || report.id_laporan}`}
                                  className="map-popup-thumb"
                                  fallback="Tidak tersedia"
                                />
                              </figure>
                            )}
                            {afterSrc && (
                              <figure>
                                <figcaption>Sesudah</figcaption>
                                <SafeImage
                                  src={afterSrc}
                                  alt={`Foto sesudah ${report.nomor_laporan || report.id_laporan}`}
                                  className="map-popup-thumb"
                                  fallback="Belum tersedia"
                                />
                              </figure>
                            )}
                          </div>
                        )}
                        <div className="map-popup-actions">
                          <button
                            type="button"
                            className="map-popup-btn map-popup-btn-primary"
                            onClick={() => handleNavigateToLocation(report)}
                          >
                            Rute ke Lokasi
                          </button>
                          <button
                            type="button"
                            className="map-popup-btn"
                            onClick={() => navigate(`/laporan-warga?laporan=${encodeURIComponent(report.id_laporan)}`)}
                          >
                            Kelola
                          </button>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                )
              })}
            </MapContainer>
            {coordinateReports.length === 0 && (
              <div className="map-placeholder-message map-empty-message">
                <strong>{state === 'error' ? 'Data backend gagal dimuat' : state === 'loading' ? 'Memuat laporan...' : 'Tidak ada koordinat pada hasil filter'}</strong>
                <span>{state === 'error' ? 'Coba muat ulang halaman.' : 'Ubah filter atau kata kunci pencarian.'}</span>
              </div>
            )}
          </div>

          <div className="radar-footer">
            <span>
              <strong>{coordinateReports.length}</strong> marker tampil dari <strong>{backendReports.length}</strong> total laporan
              {excludedByAiCount > 0 ? ` (${excludedByAiCount} laporan gagal/belum lolos validasi AI tidak dipetakan` : ''}
              {excludedByAiCount > 0 && missingCoordsCount > 0 ? `, ${missingCoordsCount} tanpa koordinat valid)` : excludedByAiCount > 0 ? ')' : missingCoordsCount > 0 ? ` (${missingCoordsCount} tanpa koordinat valid)` : ''}
            </span>
            <span>{lastUpdated ? `Data dimuat ${lastUpdated.toLocaleTimeString('id-ID')}` : 'Kondisi penerangan tidak disimpulkan dari status laporan.'}</span>
          </div>
        </section>

        {/* ===== DAFTAR LAPORAN + DETAIL DI BAWAH PETA ===== */}
        <section className="monitoringpeta-lower-grid">
          <aside className="priority-detail-card">
            {selectedReport ? (
              <>
                <div className="priority-header">
                  <div className="priority-tags">
                    <span className="report-detail-badge">LAPORAN TERPILIH</span>
                    <span className="ticket-id-tag">{selectedReport.nomor_laporan || selectedReport.id_laporan}</span>
                  </div>
                  <h3 className="priority-title">{selectedReport.deskripsi || 'Deskripsi tidak tersedia'}</h3>
                  <p className="priority-location">{selectedReport.keterangan_lokasi || 'Lokasi tidak tersedia'}</p>
                  <div className="condition-chips">
                    <span className="report-meta-chip">{CATEGORY_LABELS[selectedReport.kategori] || selectedReport.kategori || 'Kategori tidak tersedia'}</span>
                    <span className="report-meta-chip">
                      <i className="chip-dot" style={{ backgroundColor: LIGHTING_COLORS[getLightingCondition(selectedReport)] }} />
                      {LIGHTING_LABELS[getLightingCondition(selectedReport)]}
                    </span>
                    <span className={`handling-badge tone-${getStatusTone(selectedReport)}`}>{getStatusLabel(selectedReport)}</span>
                  </div>
                </div>

                <div className="before-after-grid">
                  <div className="visual-evidence-box">
                    <div className="visual-evidence-header"><span>SEBELUM · JALAN GELAP</span></div>
                    {selectedReport.foto
                      ? <SafeImage src={selectedReport.foto} alt={`Foto sebelum perbaikan ${selectedReport.nomor_laporan || selectedReport.id_laporan}`} className="evidence-thumbnail" fallback="Foto sebelum tidak tersedia" />
                      : <p className="report-data-note">Foto sebelum tidak tersedia pada data laporan.</p>}
                  </div>

                  <div className="visual-evidence-box">
                    <div className="visual-evidence-header"><span>SESUDAH · LAMPU TERANG</span></div>
                    {selectedReport.foto_bukti_url
                      ? <SafeImage src={selectedReport.foto_bukti_url} alt={`Foto sesudah perbaikan ${selectedReport.nomor_laporan || selectedReport.id_laporan}`} className="evidence-thumbnail" fallback="Foto sesudah belum tersedia" />
                      : <p className="report-data-note">Belum ada foto sesudah perbaikan.</p>}
                  </div>
                </div>

                <dl className="map-report-facts">
                  <div><dt>Kondisi penerangan (AI awal)</dt><dd>{LIGHTING_LABELS[getLightingCondition(selectedReport)]}</dd></div>
                  <div><dt>Status penanganan</dt><dd>{getStatusLabel(selectedReport)}</dd></div>
                  <div><dt>Koordinat</dt><dd>{hasCoordinates(selectedReport) ? `${selectedReport.latitude}, ${selectedReport.longitude}` : 'Tidak tersedia'}</dd></div>
                  <div><dt>Tanggal</dt><dd>{formatDate(selectedReport.tanggal_laporan)}</dd></div>
                </dl>

                <div className="priority-actions">
                  <p className="update-hint">Monitoring Peta hanya menampilkan kondisi sebelum dan sesudah perbaikan. Penanganan, bukti, dan publikasi artikel dilakukan di halaman Laporan Warga.</p>
                  <button type="button" className="btn-primary" onClick={() => navigate(`/laporan-warga?laporan=${encodeURIComponent(selectedReport.id_laporan)}`)}>Buka pengelolaan laporan</button>
                  <div className="secondary-action-row">
                    <button
                      type="button"
                      className={`btn-sec-action ${hasCoordinates(selectedReport) ? '' : 'is-coord-missing'}`}
                      onClick={() => handleNavigateToLocation(selectedReport)}
                    >
                      Rute ke lokasi
                    </button>
                    <button type="button" className="btn-sec-action" onClick={copyCoordinates} disabled={!hasCoordinates(selectedReport)}>
                      {copied ? 'Tersalin' : 'Salin koordinat'}
                    </button>
                  </div>
                  {routeError && <p className="map-route-error" role="alert">{routeError}</p>}
                </div>
              </>
            ) : (
              <div className="priority-empty-state">{state === 'error' ? 'Data backend gagal dimuat.' : state === 'loading' ? 'Memuat laporan...' : 'Tidak ada laporan untuk ditampilkan.'}</div>
            )}
          </aside>

          <aside className="other-reports-list">
            <div className="queue-header">
              <span className="queue-title">Daftar Laporan Warga</span>
              <span className="queue-count">{filteredReports.length} laporan</span>
            </div>

            <div className="list-legend-box" aria-label="Legenda indikator daftar laporan">
              <div className="legend-row">
                <span className="legend-heading">Kondisi Penerangan (Titik):</span>
                <span className="legend-item"><i className="lighting-dot" style={{ backgroundColor: LIGHTING_COLORS.dark }} />Gelap</span>
                <span className="legend-item"><i className="lighting-dot" style={{ backgroundColor: LIGHTING_COLORS.dim }} />Redup</span>
                <span className="legend-item"><i className="lighting-dot" style={{ backgroundColor: LIGHTING_COLORS.bright }} />Terang</span>
                <span className="legend-item"><i className="lighting-dot" style={{ backgroundColor: LIGHTING_COLORS.unknown }} />Belum diketahui</span>
              </div>
              <div className="legend-row">
                <span className="legend-heading">Status Penanganan (Label):</span>
                <span className="handling-badge tone-slate">Perlu / Menunggu</span>
                <span className="handling-badge tone-blue">Dalam penanganan</span>
                <span className="handling-badge tone-green">Selesai</span>
                <span className="handling-badge tone-red">Tidak valid</span>
              </div>
            </div>

            <div className="queue-items report-list-scroll">
              {filteredReports.length === 0 && (
                <p className="report-data-note">{state === 'loading' ? 'Memuat laporan...' : state === 'error' ? 'Data backend gagal dimuat.' : 'Tidak ada laporan untuk filter ini.'}</p>
              )}
              {filteredReports.map((report) => {
                const condition = getLightingCondition(report)
                const statusTone = getStatusTone(report)
                const statusLabel = getStatusLabel(report)
                return (
                  <button
                    type="button"
                    key={report.id_laporan}
                    className={`queue-item clickable ${selectedReport?.id_laporan === report.id_laporan ? 'queue-item-active' : ''}`}
                    onClick={() => selectReport(report, { focusMap: true })}
                    title="Klik untuk fokus ke lokasi laporan pada peta"
                  >
                    <i
                      className="lighting-dot"
                      style={{ backgroundColor: LIGHTING_COLORS[condition] || LIGHTING_COLORS.unknown }}
                      title={`Kondisi penerangan: ${LIGHTING_LABELS[condition]}`}
                    />
                    <span className="queue-text">
                      <span className="queue-item-top-row">
                        <span className="queue-item-title">{CATEGORY_LABELS[report.kategori] || report.kategori || 'Kategori tidak tersedia'} · {report.nomor_laporan || report.id_laporan}</span>
                        <span className={`handling-badge tone-${statusTone}`}>{statusLabel}</span>
                      </span>
                      <span className="queue-item-sub">{report.keterangan_lokasi || 'Lokasi tidak tersedia'}</span>
                      <span className="queue-item-sub">Penerangan: {LIGHTING_LABELS[condition]} · {formatDate(report.tanggal_laporan)}</span>
                      {!hasCoordinates(report) && (
                        <span className="queue-item-sub">Tidak ditampilkan di peta (koordinat tidak valid)</span>
                      )}
                    </span>
                    <span className="queue-arrow" aria-hidden="true">›</span>
                  </button>
                )
              })}
            </div>
          </aside>
        </section>
      </div>
    </Layout>
  )
}

export default MonitoringPeta
