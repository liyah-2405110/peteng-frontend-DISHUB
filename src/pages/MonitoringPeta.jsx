import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useNavigate } from 'react-router-dom'
import SafeImage from '../components/SafeImage'
import Layout from '../components/Layout'
import { getLaporanDinasBackend } from '../services/laporanService'
import 'leaflet/dist/leaflet.css'
import '../css/MonitoringPeta.css'

const CATEGORY_LABELS = {
  PJU_MATI: 'PJU mati',
  PJU_RUSAK: 'PJU rusak',
  PJU_TIDAK_ADA: 'PJU tidak tersedia',
  LAINNYA: 'Lainnya',
}

const STATUS_LABELS = {
  diproses: 'Dalam penanganan',
  dalam_penanganan: 'Dalam penanganan',
  selesai: 'Selesai ditangani',
  selesai_ditangani: 'Selesai ditangani',
  menunggu_verifikasi: 'Dalam penanganan',
}

const DONE_STATUSES = ['selesai', 'selesai_ditangani']
const HANDLING_STATUSES = ['diproses', 'dalam_penanganan', 'menunggu_verifikasi']

const LIGHTING_LABELS = {
  dark: 'Gelap / lampu tidak berfungsi',
  dim: 'Redup',
  bright: 'Baik',
  unknown: 'Belum diketahui',
}

const LIGHTING_COLORS = {
  dark: '#ef4444',
  dim: '#f59e0b',
  bright: '#10b981',
  unknown: '#94a3b8',
}

// Pusat peta cadangan (Indramayu) supaya peta tetap tampil walau belum ada laporan berkoordinat
const DEFAULT_CENTER = [-6.3264, 108.32]

const UPDATE_STATUS_OPTIONS = [
  { value: 'diproses', label: 'Dalam penanganan' },
  { value: 'selesai', label: 'Selesai ditangani' },
]

function getLightingCondition(report) {
  // Backend mengirim hasil AI dalam struktur bertingkat:
  // hasil_validasi_ai.analisis_ai.lighting_class (nilai: "gelap" / "redup" / "terang").
  // Hasil validasi AI menunjukkan kondisi AWAL saat warga melaporkan,
  // bukan kondisi setelah penanganan DISHUB (report.kondisi_penerangan).
  const aiVal = report.hasil_validasi_ai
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

  // 1) Prioritas utama: lighting_class dari analisis AI.
  const aiLighting = String(aiVal?.analisis_ai?.lighting_class || '').toLowerCase()
  if (map[aiLighting]) return map[aiLighting]

  // 2) Fallback: tingkat_kegelapan_ai (1 terang, 2 redup, 3 gelap).
  const level = aiVal?.tingkat_kegelapan_ai
  if (level === 1) return 'bright'
  if (level === 2) return 'dim'
  if (level === 3) return 'dark'

  // 3) Terakhir: kondisi_penerangan yang tersimpan pada laporan.
  const fallback = String(report.kondisi_penerangan || '').toLowerCase()
  return map[fallback] || 'unknown'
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
  return report.status_penanganan || report.status
}

function getStatusLabel(report) {
  return STATUS_LABELS[getStatusKey(report)] || 'Belum ditangani'
}

function getStatusTone(report) {
  const key = getStatusKey(report)
  if (DONE_STATUSES.includes(key)) return 'green'
  if (HANDLING_STATUSES.includes(key)) return 'amber'
  return 'muted'
}

function formatDate(value) {
  if (!value) return 'Tidak tersedia'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Tidak tersedia' : date.toLocaleString('id-ID')
}

function createMarkerIcon(condition, selected) {
  return L.divIcon({
    className: 'peteng-leaflet-marker',
    html: `<span class="map-marker-dot ${selected ? 'map-marker-selected' : ''}" style="--marker-color:${LIGHTING_COLORS[condition] || LIGHTING_COLORS.unknown}"></span>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

// Pindahkan peta ke laporan terpilih (koordinat bisa berupa string dari backend).
// Zoom dinaikkan agar lokasi laporan langsung terlihat jelas.
function MapFocus({ report, zoom = 15 }) {
  const map = useMap()
  useEffect(() => {
    if (!report) return
    const lat = Number(report.latitude)
    const lng = Number(report.longitude)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.flyTo([lat, lng], Math.max(map.getZoom(), zoom), { duration: 0.45 })
    }
  }, [report, map, zoom])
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

function MonitoringPeta() {
  const navigate = useNavigate()
  const [backendReports, setBackendReports] = useState([])
  const [backendState, setBackendState] = useState('loading')
  const [lastUpdated, setLastUpdated] = useState(null)
  const [selectedReportId, setSelectedReportId] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('Semua')
  const [statusFilter, setStatusFilter] = useState('Semua')
  const [lightingFilter, setLightingFilter] = useState('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [tilesFailed, setTilesFailed] = useState(false)
  const [copied, setCopied] = useState(false)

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

  const reports = backendReports
  const filteredReports = useMemo(() => reports.filter((report) => {
    if (categoryFilter !== 'Semua' && report.kategori !== categoryFilter) return false
    if (statusFilter !== 'Semua') {
      const group = statusFilter === 'selesai' ? DONE_STATUSES : HANDLING_STATUSES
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

  const coordinateReports = filteredReports.filter(hasCoordinates)
  const markerPositions = buildMarkerPositions(coordinateReports)
  const selectedReport = filteredReports.find((report) => report.id_laporan === selectedReportId)
    || coordinateReports[0]
    || filteredReports[0]
    || null
  // Peta hanya difokuskan saat pengguna memilih laporan dari daftar,
  // bukan saat halaman pertama kali memuat data.
  const focusedReport = selectedReportId
    ? filteredReports.find((report) => report.id_laporan === selectedReportId) || null
    : null
  const mapCenter = selectedReport && hasCoordinates(selectedReport)
    ? selectedReport
    : coordinateReports[0]
  const center = mapCenter
    ? [Number(mapCenter.latitude), Number(mapCenter.longitude)]
    : DEFAULT_CENTER
  const state = backendState

  const countStatus = (statuses) => filteredReports.filter((report) => (
    statuses.includes(report.status) || statuses.includes(report.status_penanganan)
  )).length
  const lightingCounts = useMemo(() => {
    const counts = { dark: 0, dim: 0, bright: 0, unknown: 0 }
    filteredReports.forEach((report) => { counts[getLightingCondition(report)] += 1 })
    return counts
  }, [filteredReports])
  const darkCount = lightingCounts.dark

  const mapStateLabel = state === 'error'
    ? 'Data backend gagal dimuat'
    : state === 'empty'
      ? 'Belum ada laporan dari backend'
      : state === 'loading'
        ? 'Memuat data backend...'
        : 'DATA BACKEND'

  const selectReport = (report) => {
    setSelectedReportId(report.id_laporan)
  }

  const routeUrl = selectedReport && hasCoordinates(selectedReport)
    ? `https://www.google.com/maps/dir/?api=1&destination=${Number(selectedReport.latitude)},${Number(selectedReport.longitude)}`
    : null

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
        {/* ===== BAGIAN ATAS (tidak diubah) ===== */}
        <section className="monitoringpeta-page-heading">
          <div>
            <span className="section-eyebrow">PEMETAAN LAPORAN AREA RAWAN GELAP</span>
            <h1>Monitoring Peta</h1>
            <p>Peta menunjukkan lokasi laporan, bukan pengukuran sensor kondisi penerangan.</p>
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
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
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
            ['TITIK GELAP AKTIF', darkCount, 'lokasi gangguan PJU berdasarkan data yang tersedia'],
            ['LAPORAN WARGA', filteredReports.length, 'Laporan warga dari backend sesuai filter'],
            ['DALAM PENANGANAN', countStatus(HANDLING_STATUSES), 'Laporan warga yang sedang ditangani oleh petugas'],
            ['SELESAI DITANGANI', countStatus(DONE_STATUSES), 'Laporan warga yang telah selesai ditangani oleh petugas'],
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
            <span className="map-layer-note">OpenStreetMap · © OpenStreetMap contributors</span>
          </div>

          <div className="map-toolbar" aria-label="Ringkasan kondisi penerangan">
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
            <MapContainer center={center} zoom={11} scrollWheelZoom zoomControl>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  eventHandlers={{ tileerror: () => setTilesFailed(true) }}
                />
                <MapResizer />
                <MapFocus report={focusedReport} />
                {coordinateReports.map((report) => {
                  const condition = getLightingCondition(report)
                  const position = markerPositions.get(report.id_laporan)
                    || [Number(report.latitude), Number(report.longitude)]
                  return (
                    <Marker
                      key={report.id_laporan}
                      position={position}
                      icon={createMarkerIcon(condition, selectedReport?.id_laporan === report.id_laporan)}
                      zIndexOffset={selectedReport?.id_laporan === report.id_laporan ? 1000 : 0}
                      eventHandlers={{ click: () => selectReport(report) }}
                    >
                      <Popup>
                        <strong>{report.nomor_laporan || report.id_laporan}</strong><br />
                        {report.keterangan_lokasi || 'Lokasi tidak tersedia'}<br />
                        {CATEGORY_LABELS[report.kategori] || report.kategori || 'Kategori tidak tersedia'}<br />
                        Kondisi: {LIGHTING_LABELS[condition] || 'Belum diketahui'}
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
            <span><strong>{coordinateReports.length}</strong> marker dari <strong>{filteredReports.length}</strong> laporan sesuai filter ({reports.length} laporan dari API)</span>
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
                    <span className="report-meta-chip">{getStatusLabel(selectedReport)}</span>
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
                  <div><dt>Koordinat</dt><dd>{hasCoordinates(selectedReport) ? `${selectedReport.latitude}, ${selectedReport.longitude}` : 'Tidak tersedia'}</dd></div>
                  <div><dt>Tanggal</dt><dd>{formatDate(selectedReport.tanggal_laporan)}</dd></div>
                </dl>

                <div className="priority-actions">
                  <p className="update-hint">Monitoring Peta hanya menampilkan kondisi sebelum dan sesudah perbaikan. Penanganan, bukti, dan publikasi artikel dilakukan di halaman Laporan Warga.</p>
                  <button type="button" className="btn-primary" onClick={() => navigate(`/laporan-warga?laporan=${encodeURIComponent(selectedReport.id_laporan)}`)}>Buka pengelolaan laporan</button>
                  <div className="secondary-action-row">
                    <a
                      className={`btn-sec-action ${routeUrl ? '' : 'is-disabled'}`}
                      href={routeUrl || undefined}
                      target="_blank"
                      rel="noreferrer"
                      aria-disabled={!routeUrl}
                    >
                      Rute ke lokasi
                    </a>
                    <button type="button" className="btn-sec-action" onClick={copyCoordinates} disabled={!hasCoordinates(selectedReport)}>
                      {copied ? 'Tersalin' : 'Salin koordinat'}
                    </button>
                  </div>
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
            <div className="queue-items report-list-scroll">
              {filteredReports.length === 0 && (
                <p className="report-data-note">{state === 'loading' ? 'Memuat laporan...' : state === 'error' ? 'Data backend gagal dimuat.' : 'Tidak ada laporan untuk filter ini.'}</p>
              )}
              {filteredReports.map((report) => (
                <button
                  type="button"
                  key={report.id_laporan}
                  className={`queue-item clickable ${selectedReport?.id_laporan === report.id_laporan ? 'queue-item-active' : ''}`}
                  onClick={() => selectReport(report)}
                  title="Klik untuk fokus ke lokasi laporan pada peta"
                >
                  <i className={`status-dot tone-${getStatusTone(report)}`} />
                  <span className="queue-text">
                    <span className="queue-item-title">{CATEGORY_LABELS[report.kategori] || report.kategori || 'Kategori tidak tersedia'} · {report.nomor_laporan || report.id_laporan}</span>
                    <span className="queue-item-sub">{report.keterangan_lokasi || 'Lokasi tidak tersedia'}</span>
                    <span className="queue-item-sub">{LIGHTING_LABELS[getLightingCondition(report)]} · {getStatusLabel(report)}</span>
                    <span className="queue-item-sub">{formatDate(report.tanggal_laporan)}</span>
                    {!hasCoordinates(report) && (
                      <span className="queue-item-sub">Tidak ditampilkan di peta (koordinat tidak valid)</span>
                    )}
                  </span>
                  <span className="queue-arrow" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          </aside>
        </section>
      </div>
    </Layout>
  )
}

export default MonitoringPeta