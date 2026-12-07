import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { ZoomablePhoto } from '../components/PhotoLightbox'
import {
  getLaporanDinasBackend,
  getDetailLaporanDinas,
  mulaiPenangananLaporan,
  simpanBuktiPenanganan,
  publikasikanPerbaikan,
} from '../services/laporanService'
import {
  getArtikelJalan,
  getArtikelTerkait,
  buatArtikelJalan,
  hapusArtikelJalan,
} from '../services/artikelService'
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
  terang: 'Terang',
  belum_diketahui: 'Belum diketahui',
}

const STATUS_LABELS = {
  diajukan: 'Menunggu divalidasi AI',
  diproses_ai: 'AI sedang memvalidasi',
  diterima: 'Tervalidasi AI',
  ditolak: 'Laporan tidak valid',
  gagal_validasi: 'Validasi gagal',
  diproses: 'Dalam penanganan',
  selesai: 'Selesai ditangani',
  selesai_ditangani: 'Selesai ditangani',
  perlu_penanganan: 'Perlu penanganan',
  dalam_penanganan: 'Dalam penanganan',
  menunggu_verifikasi: 'Dalam penanganan',
}

const HANDLING_LABELS = {
  perlu_penanganan: 'Perlu penanganan',
  dalam_penanganan: 'Dalam penanganan',
  menunggu_verifikasi: 'Dalam penanganan',
  selesai_ditangani: 'Selesai ditangani',
}

const AI_PHOTO_STATUS_LABELS = {
  layak_dinilai: 'Layak dinilai',
  tidak_layak_dinilai: 'Tidak layak dinilai',
  bukan_foto_jalan: 'Bukan foto jalan',
}

function formatDate(value) {
  if (!value) return 'Waktu tidak tersedia'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Waktu tidak tersedia'
    : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function formatConfidence(value) {
  if (value === null || value === undefined || value === '') return 'Tidak tersedia'
  const number = Number(value)
  if (!Number.isFinite(number)) return String(value)
  return number <= 1 ? `${(number * 100).toFixed(1)}%` : `${number.toFixed(1)}%`
}

function isFinished(report) {
  return report?.status === 'selesai' || report?.status_penanganan === 'selesai_ditangani'
}

function isPublished(report) {
  return Boolean(report?.sudah_dipublikasikan || report?.id_artikel)
}

function hasEvidence(report) {
  return Boolean(report?.foto_bukti_url || report?.foto_bukti)
}

function canUploadEvidence(report) {
  if (!report || isPublished(report)) return false
  const status = report.status
  const handling = report.status_penanganan
  if (status === 'diproses') {
    return handling === 'dalam_penanganan' || handling === 'menunggu_verifikasi'
  }
  if (status === 'selesai') {
    if (handling === 'menunggu_verifikasi') return true
    if ((handling === 'selesai_ditangani' || !handling) && !hasEvidence(report)) {
      return true
    }
  }
  return false
}

function canPublishReport(report) {
  return Boolean(
    report &&
      !isPublished(report) &&
      report.status === 'selesai' &&
      report.status_penanganan === 'selesai_ditangani' &&
      hasEvidence(report),
  )
}

function reportNumber(report) {
  return report?.nomor_laporan || report?.id_laporan || '—'
}

function reportStatusLabel(report) {
  const key = report?.status_penanganan || report?.status
  return STATUS_LABELS[key] || key || '—'
}

function buildJudul(report) {
  const lokasi = (report?.keterangan_lokasi || '').trim()
  const judul = lokasi
    ? `Perbaikan Penerangan Jalan di ${lokasi}`
    : 'Perbaikan Penerangan Jalan'
  return judul.slice(0, 150)
}

function buildIsi(report) {
  const lokasi = (report?.keterangan_lokasi || '').trim() || 'lokasi yang dilaporkan'
  const deskripsi = (report?.deskripsi || '').trim()
  const catatan = (report?.catatan_penanganan || '').trim()
  const lines = [
    deskripsi
      ? `Kronologi: Warga melaporkan ${deskripsi}`
      : `Kronologi: Warga melaporkan gangguan penerangan jalan di ${lokasi}.`,
    `Lokasi: ${lokasi}`,
  ]
  if (catatan) lines.push(`Tindakan awal Dishub: ${catatan}`)
  lines.push('Kondisi setelah perbaikan: ')
  lines.push('Dampak bagi warga: ')
  return lines.join('\n\n').slice(0, 5000)
}

// Backend mewajibkan isi minimal 20 karakter. Untuk artikel eksternal,
// dashboard hanya meminta judul dan URL, sehingga isi diisi metadata faktual
// (bukan ringkasan palsu) dari judul dan tautan yang diberikan petugas.
function buildExternalIsi(judul, url) {
  return `Tautan eksternal: ${judul.trim()}.\nSumber: ${url.trim()}`
}

function aiPhotoStatusLabel(value) {
  if (!value) return 'Tidak tersedia'
  return AI_PHOTO_STATUS_LABELS[value] || value
}

function aiLightingLabel(value) {
  if (!value) return 'Tidak tersedia'
  return LIGHTING_LABELS[String(value).toLowerCase()] || value
}

function aiInitialLightingLabel(ai) {
  const fromClass = aiLightingLabel(ai?.analisis_ai?.lighting_class)
  if (fromClass !== 'Tidak tersedia') return fromClass
  const level = Number(ai?.tingkat_kegelapan_ai)
  if (level === 3) return LIGHTING_LABELS.gelap
  if (level === 2) return LIGHTING_LABELS.redup
  if (level === 1) return LIGHTING_LABELS.terang
  return 'Belum diketahui'
}

/* ===================== A. Progres Perbaikan ===================== */
function ProgresPerbaikanSection({ onPublished }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const laporanParam = searchParams.get('laporan') || ''
  const initialLaporanParam = useRef(laporanParam)
  const detailRequestRef = useRef(0)
  const prefilledIdRef = useRef('')

  const [reports, setReports] = useState([])
  const [reportsLoading, setReportsLoading] = useState(true)
  const [reportsError, setReportsError] = useState('')
  const [selectedId, setSelectedId] = useState(laporanParam)
  const uploadFormRef = useRef(null)

  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  const [notice, setNotice] = useState('')
  const [formError, setFormError] = useState('')
  const [actionLoading, setActionLoading] = useState('')

  const [catatan, setCatatan] = useState('')
  const [kondisi, setKondisi] = useState('baik')
  const [foto, setFoto] = useState(null)
  const [fotoPreview, setFotoPreview] = useState('')
  const [fotoError, setFotoError] = useState('')

  const [judul, setJudul] = useState('')
  const [isi, setIsi] = useState('')
  const [isiTouched, setIsiTouched] = useState(false)

  const refreshReports = useCallback(async () => {
    const data = await getLaporanDinasBackend()
    const rows = Array.isArray(data) ? data : []
    const activeRows = rows.filter(item => !isFinished(item) || !isPublished(item))
    setReports(activeRows)
    setReportsError('')
    return activeRows
  }, [])

  const loadDetail = useCallback(async (id) => {
    if (!id) return
    const requestId = detailRequestRef.current + 1
    detailRequestRef.current = requestId
    setDetailLoading(true)
    setDetailError('')
    setDetail((previous) => (
      previous?.laporan?.id_laporan === id ? previous : null
    ))
    try {
      const data = await getDetailLaporanDinas(id)
      if (requestId !== detailRequestRef.current) return
      setDetail(data)
      const laporan = data?.laporan
      if (laporan) {
        // Hanya isi draf saat laporan berganti, supaya isian petugas tidak
        // terhapus ketika detail di-refresh setelah aksi simpan/terbit.
        if (prefilledIdRef.current !== laporan.id_laporan) {
          prefilledIdRef.current = laporan.id_laporan
          setJudul(buildJudul(laporan))
          setIsi(buildIsi(laporan))
          setIsiTouched(false)
        }
        setFormError('')
      }
    } catch (error) {
      if (requestId === detailRequestRef.current) {
        setDetailError(error?.message || 'Detail laporan gagal dimuat.')
      }
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const param = initialLaporanParam.current
    getLaporanDinasBackend()
      .then((data) => {
        if (!active) return
        const rows = (Array.isArray(data) ? data : []).filter(item => !isFinished(item) || !isPublished(item))
        setReports(rows)
        setReportsError('')
        if (param && rows.some((item) => item.id_laporan === param)) {
          setSelectedId(param)
          loadDetail(param)
        } else if (!param && rows.length > 0) {
          const preferred = rows.find((item) => item.status === 'diproses')
            || rows.find((item) => item.status === 'diterima')
            || rows[0]
          setSelectedId(preferred.id_laporan)
          loadDetail(preferred.id_laporan)
        }
      })
      .catch((error) => {
        if (active) setReportsError(error?.message || 'Daftar laporan gagal dimuat dari backend.')
      })
      .finally(() => { if (active) setReportsLoading(false) })
    return () => { active = false }
  }, [loadDetail])

  const report = detail?.laporan || reports.find((item) => item.id_laporan === selectedId) || null
  const progress = detail?.progres || []
  const ai = detail?.hasil_validasi_ai || report?.hasil_validasi_ai || null

  const finished = isFinished(report)
  const published = isPublished(report)
  const canStart = Boolean(
    report &&
      report.status === 'diterima' &&
      (!ai?.hasil_validasi || String(ai.hasil_validasi).toLowerCase() === 'valid'),
  )
  const canUpload = canUploadEvidence(report)
  const canPublish = canPublishReport(report)
  const isPerluBukti = finished && !hasEvidence(report)

  const judulValid = judul.trim().length >= 5 && judul.trim().length <= 150
  const deskripsiLaporan = (report?.deskripsi || '').trim()
  const isiDraft = useMemo(() => buildIsi(report), [report])
  const minIsi = useMemo(() => {
    if (!report) return 150
    // Artikel wajib lebih lengkap dari deskripsi laporan dan dari draf awal.
    return Math.min(5000, Math.max(150, deskripsiLaporan.length + 80, isiDraft.trim().length + 40))
  }, [report, deskripsiLaporan, isiDraft])
  const isiLength = isi.trim().length
  const isiValid = isiLength >= minIsi && isiLength <= 5000 && isiTouched

  useEffect(() => () => {
    if (fotoPreview.startsWith('blob:')) URL.revokeObjectURL(fotoPreview)
  }, [fotoPreview])

  const handleSelect = (event) => {
    const id = event.target.value
    setSelectedId(id)
    setDetail(null)
    prefilledIdRef.current = ''
    setDetailError('')
    setNotice('')
    setFormError('')
    setFotoError('')
    if (id) {
      setSearchParams({ laporan: id }, { replace: true })
      loadDetail(id)
    }
  }

  const focusUploadForm = () => {
    const node = uploadFormRef.current
    if (!node) return
    node.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const field = node.querySelector('textarea')
    if (field) field.focus({ preventScroll: true })
  }

  const handleResetIsiDraft = () => {
    setIsi(buildIsi(report))
    setIsiTouched(false)
    setFormError('')
  }

  const finishAction = async (id, message) => {
    await refreshReports()
    await loadDetail(id)
    setNotice(message)
  }

  const handleStart = async () => {
    if (!report || !canStart || actionLoading) return
    setActionLoading('start')
    setFormError('')
    setNotice('')
    try {
      await mulaiPenangananLaporan(report.id_laporan)
      await finishAction(report.id_laporan, 'Penanganan dimulai dan tersimpan di backend.')
    } catch (error) {
      setFormError(error?.message || 'Gagal memulai penanganan.')
    } finally {
      setActionLoading('')
    }
  }

  const handleFile = (event) => {
    const file = event.target.files?.[0] || null
    setFotoError('')
    setFoto(null)
    setFotoPreview('')
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFotoError('Pilih foto JPEG, PNG, atau WebP.')
      event.target.value = ''
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setFotoError('Ukuran foto maksimal 8 MB.')
      event.target.value = ''
      return
    }
    setFoto(file)
    setFotoPreview(URL.createObjectURL(file))
  }

  const handleUpload = async (event) => {
    event.preventDefault()
    if (!report || !canUpload || actionLoading) return
    if (catatan.trim().length < 3) {
      setFotoError('Catatan penanganan minimal 3 karakter.')
      return
    }
    if (!foto) {
      setFotoError('Pilih foto bukti perbaikan terlebih dahulu.')
      return
    }

    setActionLoading('upload')
    setFotoError('')
    setFormError('')
    setNotice('')
    try {
      const response = await simpanBuktiPenanganan(report.id_laporan, {
        catatanPenanganan: catatan.trim(),
        kondisiPenerangan: kondisi,
        fotoBukti: foto,
      })
      const hasil = response?.data
      await refreshReports()
      await loadDetail(report.id_laporan)

      if (!hasil || hasil.selesai || hasil.status === 'selesai' || hasil.status_penanganan === 'selesai_ditangani') {
        setNotice(hasil?.pesan || response?.message || 'Bukti perbaikan berhasil disimpan. Status laporan diperbarui menjadi Selesai ditangani.')
        setCatatan('')
        setFoto(null)
        setFotoPreview('')
      } else {
        setFotoError(hasil?.pesan || response?.message || 'Bukti perbaikan gagal disimpan.')
      }
    } catch (error) {
      setFotoError(error?.message || 'Gagal menyimpan bukti ke backend.')
    } finally {
      setActionLoading('')
    }
  }

  const handlePublish = async (event) => {
    event.preventDefault()
    if (!report || !canPublish || !judulValid || !isiValid || actionLoading) return
    setActionLoading('publish')
    setFormError('')
    setNotice('')
    try {
      const createdArticle = await publikasikanPerbaikan(report.id_laporan, {
        judul: judul.trim(),
        isi: isi.trim(),
      })
      const publicArticles = await getArtikelJalan().catch(() => [])
      const verifiedInPublicApi = Array.isArray(publicArticles) && publicArticles.some(
        (item) => (createdArticle?.id_artikel && item.id_artikel === createdArticle.id_artikel)
          || item.id_laporan === report.id_laporan,
      )
      await refreshReports()
      await loadDetail(report.id_laporan)
      if (verifiedInPublicApi) {
        setNotice('Artikel perbaikan berhasil diterbitkan dan telah tersedia di aplikasi warga.')
      } else if (createdArticle?.id_artikel) {
        setNotice('Artikel tersimpan di backend, tetapi belum terverifikasi pada daftar artikel aplikasi warga.')
      } else {
        setFormError('Backend tidak mengembalikan data artikel terbit. Muat ulang halaman untuk memastikan status publikasi.')
      }
      if (onPublished) onPublished()
    } catch (error) {
      setFormError(error?.message || 'Artikel perbaikan gagal diterbitkan.')
    } finally {
      setActionLoading('')
    }
  }

  const beforePhoto = report?.foto || ''
  const afterPhoto = report?.foto_bukti_url || report?.foto_bukti || ''

  return (
    <div className="pp-panel">
      <div className="pp-detail-head">
        <h2>Progres Perbaikan</h2>
        <p>Pilih laporan, mulai penanganan, unggah bukti, dan terbitkan artikel perbaikan.</p>
      </div>

      <div className="pp-report-picker">
        <label htmlFor="pp-report-select">Laporan yang ditangani</label>
        <select
          id="pp-report-select"
          className="pp-input"
          value={selectedId}
          onChange={handleSelect}
          disabled={reportsLoading}
        >
          <option value="">Pilih laporan…</option>
          {reports.map((item) => (
            <option key={item.id_laporan} value={item.id_laporan}>
              {reportNumber(item)} · {item.keterangan_lokasi || 'Lokasi tidak tersedia'} · {reportStatusLabel(item)}
            </option>
          ))}
        </select>
        {reportsError && <p className="pp-note pp-note-error" role="alert">{reportsError}</p>}
      </div>

      {!selectedId ? <div className="pp-empty">Pilih laporan untuk melihat progres perbaikan.</div>
        : detailLoading && !detail ? <div className="pp-empty">Memuat detail laporan…</div>
          : detailError ? <div className="pp-empty" role="alert"><p>{detailError}</p></div>
            : !report ? <div className="pp-empty">Laporan tidak ditemukan.</div>
              : (
                <div className="pp-detail">
                  <header className="pp-detail-head">
                    <div className="pp-detail-tags">
                      <span className={`pp-badge ${finished ? 'pp-tone-selesai' : report.status === 'diterima' ? 'pp-tone-verifikasi' : 'pp-tone-proses'}`}>
                        {finished ? 'Selesai ditangani' : report.status === 'diterima' ? 'Siap ditangani' : 'Dalam proses'}
                      </span>
                      {published && <span className="pp-badge pp-tone-selesai">Sudah dipublikasikan</span>}
                      <span className="pp-id">{reportNumber(report)}</span>
                    </div>
                    <h2>{report.keterangan_lokasi || 'Lokasi tidak tersedia'}</h2>
                    <p>{report.deskripsi || 'Deskripsi tidak tersedia'}</p>
                  </header>

                  <dl className="pp-facts">
                    <div><dt>Status laporan</dt><dd>{STATUS_LABELS[report.status] || report.status || '—'}</dd></div>
                    <div><dt>Status penanganan</dt><dd>{HANDLING_LABELS[report.status_penanganan] || report.status_penanganan || 'Belum tersedia'}</dd></div>
                    <div><dt>Kategori</dt><dd>{CATEGORY_LABELS[report.kategori] || report.kategori || '—'}</dd></div>
                    <div><dt>Tanggal laporan</dt><dd>{formatDate(report.tanggal_laporan)}</dd></div>
                    <div><dt>Kondisi awal (AI)</dt><dd>{aiInitialLightingLabel(ai)}</dd></div>
                    <div><dt>Kondisi setelah perbaikan</dt><dd>{LIGHTING_LABELS[String(report.kondisi_penerangan || '').toLowerCase()] || 'Belum diketahui'}</dd></div>
                  </dl>

                  <div className="pp-photos">
                    <figure>
                      <figcaption>Foto sebelum perbaikan</figcaption>
                      <ZoomablePhoto
                        src={beforePhoto}
                        alt={`Foto sebelum perbaikan ${reportNumber(report)}`}
                        fallback="Foto sebelum tidak tersedia"
                      />
                    </figure>
                    <figure>
                      <figcaption>Foto bukti perbaikan</figcaption>
                      <ZoomablePhoto
                        src={afterPhoto}
                        alt={`Foto bukti perbaikan ${reportNumber(report)}`}
                        fallback="Foto bukti belum tersedia"
                      />
                    </figure>
                  </div>

                  {ai && (
                    <section className="pp-ai-panel">
                      <h3>Hasil validasi AI</h3>
                      <dl className="pp-facts">
                        <div><dt>Hasil validasi</dt><dd>{ai.hasil_validasi || 'Tidak tersedia'}</dd></div>
                        <div><dt>Status foto</dt><dd>{aiPhotoStatusLabel(ai.analisis_ai?.photo_status)}</dd></div>
                        <div><dt>Kelas pencahayaan</dt><dd>{aiLightingLabel(ai.analisis_ai?.lighting_class)}</dd></div>
                        <div><dt>Confidence</dt><dd>{formatConfidence(ai.analisis_ai?.confidence ?? ai.cnn_confidence)}</dd></div>
                        <div><dt>Pesan</dt><dd>{ai.analisis_ai?.pesan || ai.catatan || 'Tidak tersedia'}</dd></div>
                      </dl>
                    </section>
                  )}

                  {report.catatan_penanganan && (
                    <div className="pp-existing-note">
                      <strong>Catatan penanganan tersimpan</strong>
                      <p>{report.catatan_penanganan}</p>
                    </div>
                  )}

                  {isPerluBukti && (
                    <div className="pp-callout pp-callout-warning">
                      <strong>Bukti perbaikan belum tersedia</strong>
                      <p>Laporan ini sudah selesai ditangani, tetapi foto bukti perbaikan belum ada. Lengkapi bukti agar artikel perbaikan dapat diterbitkan.</p>
                      <button type="button" className="pp-btn pp-btn-primary" onClick={focusUploadForm}>
                        Lengkapi Bukti Perbaikan
                      </button>
                    </div>
                  )}

                  {notice && <p className="pp-note pp-note-success" role="status">{notice}</p>}
                  {formError && <p className="pp-note pp-note-error" role="alert">{formError}</p>}

                  {canStart && (
                    <div className="pp-update">
                      <h3>Mulai penanganan</h3>
                      <p className="pp-note">Laporan sudah tervalidasi AI. Mulai penanganan agar form bukti perbaikan tersedia.</p>
                      <button type="button" className="pp-btn pp-btn-primary" disabled={actionLoading === 'start'} onClick={handleStart}>
                        {actionLoading === 'start' ? 'Memulai…' : 'Mulai Penanganan'}
                      </button>
                    </div>
                  )}

                  {!canStart && !canUpload && !finished && report.status === 'diproses' && (
                    <p className="pp-note pp-note-error">Status penanganan belum siap untuk unggah bukti. Muat ulang halaman atau periksa status laporan.</p>
                  )}

                  {['diajukan', 'diproses_ai'].includes(report.status) && (
                    <p className="pp-note">Laporan masih menunggu validasi AI. Penanganan dapat dimulai setelah laporan berstatus tervalidasi.</p>
                  )}

                  {['ditolak', 'gagal_validasi'].includes(report.status) && (
                    <p className="pp-note pp-note-error">
                      {report.status === 'ditolak'
                        ? 'Laporan dinyatakan tidak valid oleh AI. Laporan ini tidak dapat ditangani.'
                        : 'Validasi AI belum berhasil. Coba ulang validasi dari halaman Laporan Warga.'}
                    </p>
                  )}

                  {canUpload && (
                    <form className="pp-form pp-update" onSubmit={handleUpload} ref={uploadFormRef}>
                      <h3>{isPerluBukti ? 'Lengkapi bukti perbaikan' : 'Unggah bukti perbaikan'}</h3>
                      <p className="pp-note">
                        Setelah foto bukti perbaikan berhasil disimpan, status laporan otomatis berubah menjadi Selesai ditangani.
                      </p>
                      <label htmlFor="pp-catatan">Catatan penanganan</label>
                      <textarea
                        id="pp-catatan"
                        className="pp-input"
                        rows="3"
                        maxLength={2000}
                        value={catatan}
                        onChange={(event) => setCatatan(event.target.value)}
                        placeholder="Jelaskan tindakan perbaikan yang dilakukan…"
                        required
                      />
                      <label htmlFor="pp-kondisi">Kondisi penerangan setelah perbaikan</label>
                      <select id="pp-kondisi" className="pp-input" value={kondisi} onChange={(event) => setKondisi(event.target.value)}>
                        <option value="baik">Baik / terang</option>
                        <option value="redup">Redup</option>
                        <option value="gelap">Masih gelap / bermasalah</option>
                        <option value="belum_diketahui">Belum diketahui</option>
                      </select>
                      <label htmlFor="pp-foto">Foto bukti perbaikan (JPEG/PNG/WebP, maks. 8 MB)</label>
                      <input
                        id="pp-foto"
                        className="pp-input pp-file-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFile}
                        required
                      />
                      {fotoPreview && (
                        <div className="pp-photo-preview-wrap">
                          <span>Pratinjau bukti</span>
                          <img className="pp-photo pp-photo-preview" src={fotoPreview} alt="Pratinjau foto bukti perbaikan" />
                        </div>
                      )}
                      {fotoError && <p className="pp-note pp-note-error" role="alert">{fotoError}</p>}
                      <button type="submit" className="pp-btn pp-btn-primary" disabled={actionLoading === 'upload'}>
                        {actionLoading === 'upload' ? 'Menyimpan…' : 'Simpan Bukti Perbaikan'}
                      </button>
                    </form>
                  )}

                  {canPublish && (
                    <form className="pp-form pp-update" onSubmit={handlePublish}>
                      <h3>Terbitkan artikel perbaikan</h3>
                      <p className="pp-note">Artikel dapat diterbitkan setelah laporan selesai ditangani dan memiliki foto bukti perbaikan.</p>

                      <div className="pp-isi-reference">
                        <span>Deskripsi laporan (referensi)</span>
                        <p>{deskripsiLaporan || 'Deskripsi laporan tidak tersedia.'}</p>
                        <small>{deskripsiLaporan.length} karakter</small>
                      </div>

                      <label htmlFor="pp-publish-judul">Judul artikel</label>
                      <input
                        id="pp-publish-judul"
                        className="pp-input"
                        value={judul}
                        onChange={(event) => setJudul(event.target.value)}
                        maxLength={150}
                        required
                      />

                      <div className="pp-isi-label-row">
                        <label htmlFor="pp-publish-isi">Isi artikel lengkap</label>
                        <button
                          type="button"
                          className="pp-btn"
                          onClick={handleResetIsiDraft}
                          disabled={actionLoading === 'publish'}
                        >
                          Isi ulang draf
                        </button>
                      </div>
                      <textarea
                        id="pp-publish-isi"
                        className="pp-input"
                        rows="10"
                        value={isi}
                        onChange={(event) => {
                          setIsi(event.target.value)
                          setIsiTouched(true)
                        }}
                        maxLength={5000}
                        required
                        aria-describedby="pp-isi-help"
                      />
                      <div className="pp-isi-meta">
                        <small id="pp-isi-help">
                          Tulis lebih lengkap dari deskripsi laporan: kronologi, kondisi sebelum perbaikan, tindakan
                          Dishub, hasil setelah perbaikan, dan dampak bagi warga.
                        </small>
                        <span className={isiLength < minIsi ? 'pp-count pp-count-warn' : 'pp-count'}>
                          {isiLength} / {minIsi} karakter
                        </span>
                      </div>
                      {!judulValid && <small className="pp-note-error">Judul minimal 5 karakter.</small>}
                      {!isiTouched && (
                        <small className="pp-note">
                          Draf awal terisi dari data laporan. Perluas dan lengkapi sebelum menerbitkan artikel.
                        </small>
                      )}
                      {isiTouched && isiLength < minIsi && (
                        <small className="pp-note-error">
                          Isi artikel minimal {minIsi} karakter dan harus lebih lengkap dari deskripsi laporan.
                        </small>
                      )}
                      <button type="submit" className="pp-btn pp-btn-primary" disabled={!canPublish || !judulValid || !isiValid || actionLoading === 'publish'}>
                        {actionLoading === 'publish' ? 'Menerbitkan…' : 'Terbitkan artikel perbaikan'}
                      </button>
                    </form>
                  )}

                  {published && (
                    <div className="pp-published-note" role="status">
                      <strong>Artikel perbaikan sudah terbit</strong>
                      <p>Artikel perbaikan berhasil diterbitkan dan telah tersedia di aplikasi warga. Lihat riwayat lengkap pada tab Laporan Selesai.</p>
                    </div>
                  )}

                  {progress.length > 0 && (
                    <section className="pp-history">
                      <h3>Riwayat progres</h3>
                      <ol>
                        {progress.map((item) => (
                          <li key={item.id_progres}>
                            <strong>{item.judul}</strong>
                            <p>{item.deskripsi}</p>
                            <small>{formatDate(item.tanggal_progres || item.created_at)}</small>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                </div>
              )}
    </div>
  )
}

/* ===================== Laporan Selesai ===================== */
function LaporanSelesaiSection({ onSelectReport }) {
  const [reports, setReports] = useState([])
  const [articles, setArticles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('semua')

  useEffect(() => {
    let active = true
    Promise.all([getLaporanDinasBackend(), getArtikelJalan()])
      .then(([reportRows, articleRows]) => {
        if (!active) return
        const finishedRows = (Array.isArray(reportRows) ? reportRows : [])
          .filter((item) => isFinished(item))
          .sort((a, b) => (
            (new Date(b.tanggal_penanganan || b.tanggal_laporan).getTime() || 0)
            - (new Date(a.tanggal_penanganan || a.tanggal_laporan).getTime() || 0)
          ))
        setReports(finishedRows)
        setArticles(Array.isArray(articleRows) ? articleRows : [])
        setError('')
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Gagal memuat riwayat laporan selesai dan data publikasi dari backend.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  // Tentukan status publikasi murni berdasarkan keberadaan artikel di endpoint publik (/api/artikel)
  // yang dikonsumsi oleh aplikasi mobile warga.
  const articleMaps = useMemo(() => {
    const byLaporan = new Map()
    const byId = new Map()
    articles.forEach((article) => {
      if (article?.id_laporan) byLaporan.set(article.id_laporan, article)
      if (article?.id_artikel) byId.set(article.id_artikel, article)
    })
    return { byLaporan, byId }
  }, [articles])

  const enrichedReports = useMemo(
    () => reports.map((item) => {
      const article = articleMaps.byLaporan.get(item.id_laporan)
        || (item.id_artikel ? articleMaps.byId.get(item.id_artikel) : null)
        || null
      const publishedToMobile = Boolean(article && article.id_artikel)
      return { report: item, article, publishedToMobile }
    }),
    [reports, articleMaps],
  )

  const counts = useMemo(() => {
    let published = 0
    let unpublished = 0
    enrichedReports.forEach((entry) => {
      if (entry.publishedToMobile) published += 1
      else unpublished += 1
    })
    return { total: enrichedReports.length, published, unpublished }
  }, [enrichedReports])

  const visibleEntries = useMemo(() => {
    if (filter === 'published') return enrichedReports.filter((entry) => entry.publishedToMobile)
    if (filter === 'unpublished') return enrichedReports.filter((entry) => !entry.publishedToMobile)
    return enrichedReports
  }, [enrichedReports, filter])

  if (loading) return <div className="pp-empty">Memuat riwayat laporan selesai dan status publikasi…</div>
  if (error) return <div className="pp-empty pp-note-error" role="alert"><p>{error}</p></div>

  return (
    <div className="pp-panel pp-history-panel">
      <div className="pp-detail-head">
        <h2>Riwayat Laporan Selesai &amp; Status Publikasi</h2>
        <p>Status publikasi diverifikasi langsung terhadap daftar artikel yang tersedia pada endpoint aplikasi warga.</p>
      </div>

      <div className="pp-summary-strip" aria-label="Ringkasan publikasi laporan selesai">
        <span className="pp-summary-chip">Total selesai: <strong>{counts.total}</strong></span>
        <span className="pp-summary-chip pp-summary-published">Sudah dipublikasikan: <strong>{counts.published}</strong></span>
        <span className="pp-summary-chip pp-summary-pending">Belum dipublikasikan: <strong>{counts.unpublished}</strong></span>
      </div>

      <div className="pp-filter-pills" role="group" aria-label="Filter status publikasi">
        {[
          ['semua', `Semua (${counts.total})`],
          ['published', `Sudah dipublikasikan (${counts.published})`],
          ['unpublished', `Belum dipublikasikan (${counts.unpublished})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`pp-filter-pill ${filter === key ? 'is-active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {visibleEntries.length === 0 ? (
        <div className="pp-empty">
          {reports.length === 0
            ? 'Belum ada laporan yang selesai ditangani.'
            : 'Tidak ada laporan selesai yang sesuai dengan filter publikasi ini.'}
        </div>
      ) : (
        <div className="pp-completed-list">
          {visibleEntries.map(({ report: item, article, publishedToMobile }) => {
            const beforeSrc = article?.gambar_sebelum || item.foto || ''
            const afterSrc = article?.gambar || item.foto_bukti_url || item.foto_bukti || ''
            return (
              <article key={item.id_laporan} className="pp-completed-card">
                <header className="pp-completed-head">
                  <div className="pp-detail-tags">
                    <span className="pp-id">{reportNumber(item)}</span>
                    <span className="pp-badge pp-tone-selesai">Selesai ditangani</span>
                    <span className={`pp-badge ${publishedToMobile ? 'pp-tone-selesai' : 'pp-tone-proses'}`}>
                      {publishedToMobile ? 'Sudah dipublikasikan' : 'Belum dipublikasikan'}
                    </span>
                  </div>
                  <h3>{item.keterangan_lokasi || 'Lokasi tidak tersedia'}</h3>
                </header>

                <p className={`pp-pub-status-msg ${publishedToMobile ? 'is-published' : 'is-pending'}`} role="status">
                  {publishedToMobile
                    ? 'Artikel perbaikan berhasil diterbitkan dan telah tersedia di aplikasi warga.'
                    : 'Laporan telah selesai ditangani, tetapi belum dipublikasikan ke aplikasi warga.'}
                </p>

                <dl className="pp-facts">
                  <div><dt>Nomor laporan</dt><dd>{reportNumber(item)}</dd></div>
                  <div><dt>Lokasi laporan</dt><dd>{item.keterangan_lokasi || 'Tidak tersedia'}</dd></div>
                  <div><dt>Tanggal laporan</dt><dd>{formatDate(item.tanggal_laporan)}</dd></div>
                  <div><dt>Tanggal penyelesaian penanganan</dt><dd>{item.tanggal_penanganan ? formatDate(item.tanggal_penanganan) : 'Belum tersedia'}</dd></div>
                  <div><dt>Status publikasi</dt><dd>{publishedToMobile ? 'Sudah dipublikasikan' : 'Belum dipublikasikan'}</dd></div>
                  <div><dt>Tanggal publikasi</dt><dd>{article?.tanggal_terbit ? formatDate(article.tanggal_terbit) : 'Belum tersedia'}</dd></div>
                </dl>

                {publishedToMobile && article ? (
                  <div className="pp-article-summary">
                    <div className="pp-article-summary-head">
                      <strong>Informasi Artikel Diterbitkan</strong>
                      <span className="pp-id">ID Artikel: {article.id_artikel}</span>
                    </div>
                    <h4>{article.judul}</h4>
                    <p className="pp-article-body">{article.isi}</p>
                    {(beforeSrc || afterSrc) && (
                      <div className="pp-photos">
                        <figure>
                          <figcaption>Sebelum perbaikan</figcaption>
                          <ZoomablePhoto src={beforeSrc} alt={`Foto sebelum ${reportNumber(item)}`} fallback="Foto sebelum tidak tersedia" />
                        </figure>
                        <figure>
                          <figcaption>Sesudah perbaikan</figcaption>
                          <ZoomablePhoto src={afterSrc} alt={`Foto sesudah ${reportNumber(item)}`} fallback="Foto sesudah tidak tersedia" />
                        </figure>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="pp-completed-actions">
                    <button
                      type="button"
                      className="pp-btn pp-btn-primary"
                      onClick={() => onSelectReport && onSelectReport(item.id_laporan)}
                    >
                      {hasEvidence(item) ? 'Terbitkan di Progres Perbaikan' : 'Lengkapi Bukti di Progres Perbaikan'}
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ===================== B. Artikel Eksternal ===================== */
function ArtikelEksternalSection({ refreshKey, setRefreshKey }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [formError, setFormError] = useState('')
  const [judul, setJudul] = useState('')
  const [url, setUrl] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    getArtikelTerkait()
      .then((data) => {
        if (!active) return
        setItems(Array.isArray(data) ? data : [])
        setLoadError('')
      })
      .catch((error) => {
        if (active) setLoadError(error?.message || 'Daftar artikel eksternal gagal dimuat.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey])

  const sorted = useMemo(
    () => [...items].sort(
      (a, b) => (new Date(b.tanggal_terbit || b.created_at).getTime() || 0) - (new Date(a.tanggal_terbit || a.created_at).getTime() || 0),
    ),
    [items],
  )

  const submit = async (event) => {
    event.preventDefault()
    setFormError('')
    setNotice('')

    const judulFinal = judul.trim()
    const urlFinal = url.trim()
    if (judulFinal.length < 5) { setFormError('Judul artikel minimal 5 karakter.'); return }
    if (judulFinal.length > 150) { setFormError('Judul artikel maksimal 150 karakter.'); return }
    if (!urlFinal) { setFormError('URL tautan website wajib diisi.'); return }
    try {
      const parsed = new URL(urlFinal)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setFormError('URL harus diawali dengan http:// atau https://')
        return
      }
    } catch {
      setFormError('URL tautan website tidak valid.')
      return
    }

    setSaving(true)
    try {
      const created = await buatArtikelJalan({
        judul: judulFinal,
        kategori: 'PJU',
        lokasi: '',
        isi: buildExternalIsi(judulFinal, urlFinal),
        sumber_url: urlFinal,
      })
      if (created) setItems((prev) => [created, ...prev])
      setJudul('')
      setUrl('')
      setNotice('Artikel eksternal berhasil disimpan dan diteruskan ke aplikasi warga.')
      if (setRefreshKey) setRefreshKey((key) => key + 1)
    } catch (error) {
      setFormError(error?.message || 'Gagal menyimpan artikel eksternal.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`Hapus artikel eksternal "${item.judul}"?`)) return
    setNotice('')
    setFormError('')
    try {
      await hapusArtikelJalan(item.id_artikel)
      setItems((prev) => prev.filter((row) => row.id_artikel !== item.id_artikel))
      setNotice('Artikel eksternal berhasil dihapus.')
      if (setRefreshKey) setRefreshKey((key) => key + 1)
    } catch (error) {
      setFormError(error?.message || 'Artikel eksternal gagal dihapus.')
    }
  }

  return (
    <div className="pp-panel">
      <div className="pp-detail-head">
        <h2>Artikel Eksternal</h2>
        <p>Tambahkan tautan artikel atau informasi dari website eksternal. Artikel disimpan di backend dan ikut diteruskan ke aplikasi warga melalui endpoint artikel publik.</p>
      </div>

      <form className="pp-form" onSubmit={submit}>
        <label htmlFor="ae-judul">Judul artikel</label>
        <input
          id="ae-judul"
          className="pp-input"
          value={judul}
          onChange={(event) => setJudul(event.target.value)}
          maxLength={150}
          required
          placeholder="Contoh: Panduan pemeliharaan lampu jalan LED"
        />
        <label htmlFor="ae-url">URL atau tautan website</label>
        <input
          id="ae-url"
          className="pp-input"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          maxLength={500}
          required
          placeholder="https://example.com/artikel-penerangan-jalan"
        />
        <small>Keterangan singkat disusun otomatis dari judul dan URL agar backend tetap memenuhi kontrak isi minimal 20 karakter. Tidak ada ringkasan atau isi palsu yang dibuat.</small>
        {formError && <p className="pp-note pp-note-error" role="alert">{formError}</p>}
        {notice && <p className="pp-note pp-note-success" role="status">{notice}</p>}
        <div className="pp-actions">
          <button type="submit" className="pp-btn pp-btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan Artikel Eksternal'}
          </button>
        </div>
      </form>

      <div className="pp-articles pp-external-list">
        <h3>Daftar Artikel Eksternal</h3>
        {loading ? <div className="pp-empty">Memuat artikel eksternal…</div>
          : loadError ? <div className="pp-empty" role="alert">{loadError}</div>
            : sorted.length === 0 ? <div className="pp-empty">Belum ada artikel eksternal yang ditambahkan.</div>
              : sorted.map((item) => (
                <article key={item.id_artikel} className="pp-article">
                  <div className="pp-article-meta">
                    <span className="pp-badge pp-tone-selesai">Eksternal</span>
                    <time>{formatDate(item.tanggal_terbit || item.created_at)}</time>
                  </div>
                  <h2>{item.judul}</h2>
                  {item.sumber_url && (
                    <a href={item.sumber_url} target="_blank" rel="noreferrer" className="pp-btn pp-btn-primary pp-link-button">
                      Buka tautan website
                    </a>
                  )}
                  {item.isi && <p className="pp-article-body">{item.isi}</p>}
                  <div className="pp-actions">
                    <span className="pp-id">ID: {item.id_artikel}</span>
                    <button type="button" className="pp-btn pp-btn-danger" onClick={() => remove(item)}>Hapus</button>
                  </div>
                </article>
              ))}
      </div>
    </div>
  )
}

/* ===================== Halaman Utama ===================== */
function PublikasiProgres() {
  const [searchParams, setSearchParams] = useSearchParams()
  const laporanParam = searchParams.get('laporan') || ''
  const [tab, setTab] = useState('progres')
  const [refreshKey, setRefreshKey] = useState(0)

  const handleOpenInProgress = (idLaporan) => {
    setSearchParams({ laporan: idLaporan }, { replace: true })
    setTab('progres')
  }

  return (
    <Layout>
      <main className="pp-page">
        <header className="pp-header">
          <h1>Publikasi Progres</h1>
          <p>Kelola progres perbaikan laporan warga, riwayat publikasi laporan selesai, dan artikel eksternal yang diteruskan ke aplikasi warga.</p>
        </header>

        <div className="pp-tabs" role="tablist" aria-label="Bagian publikasi">
          <button type="button" role="tab" aria-selected={tab === 'progres'} className="pp-tab" onClick={() => setTab('progres')}>Progres Perbaikan</button>
          <button type="button" role="tab" aria-selected={tab === 'selesai'} className="pp-tab" onClick={() => setTab('selesai')}>Laporan Selesai</button>
          <button type="button" role="tab" aria-selected={tab === 'eksternal'} className="pp-tab" onClick={() => setTab('eksternal')}>Artikel Eksternal</button>
        </div>

        {tab === 'progres' ? (
          <>
            {laporanParam && <p className="pp-note pp-selected-note">Laporan dipilih dari halaman sebelumnya. ID laporan: <span className="pp-id">{laporanParam}</span></p>}
            <ProgresPerbaikanSection onPublished={() => setRefreshKey((key) => key + 1)} />
          </>
        ) : tab === 'selesai' ? (
          <LaporanSelesaiSection key={refreshKey} onSelectReport={handleOpenInProgress} />
        ) : (
          <ArtikelEksternalSection refreshKey={refreshKey} setRefreshKey={setRefreshKey} />
        )}
      </main>
    </Layout>
  )
}

export default PublikasiProgres
