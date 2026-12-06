import { useState } from 'react'
import logoPeteng from '../assets/logo-peteng.png'

const SCREENS = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'lapor', label: 'Form Lapor PJU' },
  { id: 'peta', label: 'Lokasi & Rute' },
  { id: 'detail', label: 'Status & Info' },
]

function MobileBottomNav({ activeIndex }) {
  const items = [
    { label: 'Beranda', icon: 'home' },
    { label: 'Peta', icon: 'map' },
    { label: 'Lapor', icon: 'cam' },
    { label: 'Artikel', icon: 'doc' },
  ]
  return (
    <div className="sp-bottom-nav" aria-hidden="true">
      {items.map((item, idx) => (
        <div key={item.label} className={`sp-bnav-item ${idx === activeIndex ? 'is-active' : ''}`}>
          <span className="sp-bnav-dot" />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  )
}

function ScreenContent({ screenId }) {
  if (screenId === 'beranda') {
    return (
      <div className="sp-screen-body sp-bg-broken">
        <div className="sp-brand-row">
          <img src={logoPeteng} alt="Logo PETENG" className="sp-mini-logo" />
          <span className="sp-pill-badge">Warga</span>
        </div>
        <div className="sp-greeting">
          <strong>Halo, Pengguna PETENG!</strong>
          <span>Kabupaten Indramayu, Jawa Barat</span>
        </div>
        <div className="sp-card">
          <h4>Pemetaan &amp; Rekomendasi Rute Area Gelap</h4>
          <p>Temukan rute yang lebih terang dan laporkan kondisi penerangan jalan.</p>
          <div className="sp-btn-navy">Temukan rute aman</div>
        </div>
        <div className="sp-section-lbl">Kondisi Penerangan Sekitar</div>
        <div className="sp-light-tiles">
          <div className="sp-tile sp-tile-dark">Gelap</div>
          <div className="sp-tile sp-tile-dim">Remang</div>
          <div className="sp-tile sp-tile-bright">Terang</div>
        </div>
        <MobileBottomNav activeIndex={0} />
      </div>
    )
  }

  if (screenId === 'lapor') {
    return (
      <div className="sp-screen-body sp-bg-broken">
        <div className="sp-top-title">Lapor Kondisi PJU</div>
        <div className="sp-card sp-card-compact">
          <div className="sp-field-lbl">Lokasi GPS Terdeteksi</div>
          <div className="sp-gps-chip">Jl. Jend. Sudirman, Indramayu</div>
          <div className="sp-field-lbl">Foto Kondisi Jalan</div>
          <div className="sp-photo-box">
            <span>Foto Kamera / Galeri</span>
          </div>
          <div className="sp-field-lbl">Kategori Masalah</div>
          <div className="sp-chip-row">
            <span className="sp-cat active">PJU Mati Total</span>
            <span className="sp-cat">Redup / Kedip</span>
          </div>
          <div className="sp-field-lbl">Tingkat Kegelapan</div>
          <div className="sp-level-row">
            <span className="sp-lvl">1</span>
            <span className="sp-lvl">2</span>
            <span className="sp-lvl active">3 · Gelap</span>
          </div>
          <div className="sp-btn-navy">Kirim Laporan</div>
        </div>
        <MobileBottomNav activeIndex={2} />
      </div>
    )
  }

  if (screenId === 'peta') {
    return (
      <div className="sp-screen-body sp-bg-broken">
        <div className="sp-top-title">Peta &amp; Pemilihan Lokasi</div>
        <div className="sp-route-inputs">
          <div className="sp-route-pill">Titik Awal: Lokasi GPS Anda</div>
          <div className="sp-route-pill">Tujuan: Alun-alun Indramayu</div>
        </div>
        <div className="sp-map-canvas" aria-hidden="true">
          <svg viewBox="0 0 220 130" className="sp-map-svg">
            <rect width="220" height="130" fill="#e2e8f0" />
            <path d="M0 30 H220 M0 75 H220 M0 110 H220 M45 0 V130 M115 0 V130 M175 0 V130" stroke="#cbd5e1" strokeWidth="4" />
            <path d="M35 104 L85 75 L130 75 L182 32" fill="none" stroke="#16834a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M85 75 L85 32 L182 32" fill="none" stroke="#d92745" strokeWidth="3.5" strokeDasharray="5 4" strokeLinecap="round" />
            <circle cx="35" cy="104" r="6" fill="#172554" stroke="#ffffff" strokeWidth="2" />
            <circle cx="182" cy="32" r="6" fill="#16834a" stroke="#ffffff" strokeWidth="2" />
          </svg>
          <div className="sp-map-legend">
            <span><i style={{ background: '#16834a' }} />Terang</span>
            <span><i style={{ background: '#f59e0b' }} />Redup</span>
            <span><i style={{ background: '#dc2626' }} />Gelap</span>
          </div>
        </div>
        <div className="sp-card sp-card-compact">
          <div className="sp-route-meta">
            <strong>Rute Penerangan Terbaik</strong>
            <span>2,4 km · ±6 mnt</span>
          </div>
        </div>
        <MobileBottomNav activeIndex={1} />
      </div>
    )
  }

  return (
    <div className="sp-screen-body sp-bg-broken">
      <div className="sp-top-title">Detail &amp; Status Laporan</div>
      <div className="sp-card sp-card-compact">
        <div className="sp-status-head">
          <span className="sp-ticket">LP-2026-0042</span>
          <span className="sp-status-done">Selesai Ditangani</span>
        </div>
        <h4>Jl. Gatot Subroto, Indramayu</h4>
        <p>Validasi AI awal: Terverifikasi gelap · Lampu PJU telah diperbaiki oleh petugas DISHUB.</p>
        <div className="sp-compare-row">
          <div className="sp-compare-box sp-before">Sebelum (Gelap)</div>
          <div className="sp-compare-box sp-after">Bukti Perbaikan</div>
        </div>
      </div>
      <div className="sp-card sp-card-compact">
        <div className="sp-field-lbl">Informasi Jalan DISHUB</div>
        <p>Notifikasi tindak lanjut diterima saat perbaikan selesai ditangani.</p>
      </div>
      <MobileBottomNav activeIndex={3} />
    </div>
  )
}

function PhoneFrame({ screenId, variant = 'main', onSelect }) {
  const titleMap = {
    beranda: 'Layar Utama',
    lapor: 'Formulir Laporan',
    peta: 'Pemilihan Lokasi & Rute',
    detail: 'Detail & Status',
  }

  return (
    <div
      className={`sp-phone sp-phone-${variant}`}
      onClick={onSelect ? () => onSelect(screenId) : undefined}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={onSelect ? (e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(screenId) } : undefined}
      aria-label={onSelect ? `Lihat pratinjau ${titleMap[screenId]}` : undefined}
    >
      <div className="sp-bezel">
        <div className="sp-notch">
          <span className="sp-speaker" />
          <span className="sp-cam" />
        </div>
        <div className="sp-statusbar">
          <span>20:15</span>
          <span>PETENG Mobile</span>
        </div>
        <div className="sp-viewport">
          <ScreenContent screenId={screenId} />
        </div>
        <div className="sp-home-bar" />
      </div>
    </div>
  )
}

function SmartphonePrototype() {
  const [activeScreen, setActiveScreen] = useState('beranda')

  const leftScreen = activeScreen === 'lapor' ? 'beranda' : 'lapor'
  const rightScreen = activeScreen === 'peta' ? 'detail' : 'peta'

  return (
    <div className="sp-showcase">
      <div className="sp-tabs" role="tablist" aria-label="Pratinjau layar aplikasi mobile PETENG">
        {SCREENS.map((screen) => (
          <button
            key={screen.id}
            type="button"
            role="tab"
            aria-selected={activeScreen === screen.id}
            className={`sp-tab-btn ${activeScreen === screen.id ? 'is-active' : ''}`}
            onClick={() => setActiveScreen(screen.id)}
          >
            {screen.label}
          </button>
        ))}
      </div>

      <div className="sp-stage">
        <PhoneFrame screenId={leftScreen} variant="left" onSelect={setActiveScreen} />
        <PhoneFrame screenId={activeScreen} variant="main" />
        <PhoneFrame screenId={rightScreen} variant="right" onSelect={setActiveScreen} />
      </div>

      <p className="sp-disclaimer">
        Ilustrasi antarmuka aplikasi mobile warga PETENG berdasarkan fitur pelaporan PJU, pemilihan lokasi, rute penerangan, dan status tindak lanjut.
      </p>
    </div>
  )
}

export default SmartphonePrototype
