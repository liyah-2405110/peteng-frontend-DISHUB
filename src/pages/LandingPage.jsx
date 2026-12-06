import { useState } from 'react'
import { Link } from 'react-router-dom'
import logoPeteng from '../assets/logo-peteng.png'
import SmartphonePrototype from '../components/SmartphonePrototype'
import '../css/LandingPage.css'

const PJU_ISSUES = [
  {
    title: 'PJU Mati Total',
    desc: 'Lampu penerangan jalan tidak menyala sama sekali pada malam hari sehingga menimbulkan titik rawan gelap.',
  },
  {
    title: 'PJU Redup / Berkedip',
    desc: 'Intensitas cahaya menurun atau tidak stabil yang mengganggu jarak pandang pengendara dan pejalan kaki.',
  },
  {
    title: 'Tiang Roboh / Rusak',
    desc: 'Kerusakan fisik pada tiang, panel, atau arm lampu yang berpotensi membahayakan pengguna jalan.',
  },
  {
    title: 'Belum Ada Jaringan PJU',
    desc: 'Ruas jalan permukiman maupun penghubung yang belum memiliki instalasi lampu penerangan jalan.',
  },
]

const WORKFLOW_STEPS = [
  {
    step: 'Tahap 1',
    title: 'Warga Mengirim Laporan PJU',
    desc: 'Masyarakat membuat laporan PJU melalui aplikasi mobile PETENG dengan mengirimkan titik lokasi GPS, kategori masalah, deskripsi, dan foto permasalahan.',
  },
  {
    step: 'Tahap 2',
    title: 'Validasi Awal oleh AI',
    desc: 'Laporan yang masuk diproses melalui mekanisme validasi AI untuk memeriksa kelayakan foto jalan dan kondisi pencahayaan awal.',
  },
  {
    step: 'Tahap 3',
    title: 'Pemantauan oleh Petugas DISHUB',
    desc: 'Petugas DISHUB memantau sebaran titik gelap dan rincian laporan melalui website Monitoring Peta dan halaman Laporan Warga.',
  },
  {
    step: 'Tahap 4',
    title: 'Penanganan & Bukti Perbaikan',
    desc: 'Petugas memulai penanganan di lapangan, melakukan perbaikan PJU, dan mengunggah foto bukti perbaikan beserta catatan hasil penanganan.',
  },
  {
    step: 'Tahap 5',
    title: 'Selesai Ditangani & Notifikasi Mobile',
    desc: 'Setelah foto bukti perbaikan berhasil disimpan, status laporan diperbarui menjadi Selesai Ditangani dan notifikasi dikirim ke aplikasi mobile pelapor melalui FCM.',
  },
]

function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="lp-page">
      {/* ==================== NAVBAR ==================== */}
      <header className="lp-navbar">
        <div className="lp-container lp-navbar-inner">
          <a href="#beranda" className="lp-brand" onClick={closeMenu}>
            <img src={logoPeteng} alt="Logo PETENG-DISHUB" className="lp-brand-logo" />
            <div className="lp-brand-text">
              <span className="lp-brand-name">PETENG-DISHUB</span>
              <span className="lp-brand-sub">Dinas Perhubungan Kab. Indramayu</span>
            </div>
          </a>

          <button
            type="button"
            className="lp-nav-toggle"
            aria-expanded={menuOpen}
            aria-label="Buka atau tutup menu navigasi"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span />
            <span />
            <span />
          </button>

          <nav className={`lp-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Navigasi utama">
            <a href="#beranda" className="lp-nav-link" onClick={closeMenu}>
              Beranda
            </a>
            <a href="#tentang" className="lp-nav-link" onClick={closeMenu}>
              Tentang
            </a>
            <Link to="/login" className="lp-btn-login" onClick={closeMenu}>
              Login
            </Link>
          </nav>
        </div>
      </header>

      {/* ==================== HERO SECTION ==================== */}
      <main>
        <section id="beranda" className="lp-hero">
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <span className="lp-eyebrow">SISTEM PELAPORAN &amp; PEMETAAN PJU</span>
              <h1>
                Pemantauan Penerangan Jalan Umum Lebih Cepat, Akurat, dan Terintegrasi
              </h1>
              <p className="lp-hero-desc">
                <strong>PETENG-DISHUB</strong> adalah sistem layanan terpadu yang membantu masyarakat
                melaporkan permasalahan Penerangan Jalan Umum (PJU) langsung dari aplikasi mobile
                sekaligus membantu petugas Dinas Perhubungan memantau sebaran titik gelap dan
                menindaklanjuti perbaikan secara transparan.
              </p>

              <div className="lp-hero-actions">
                <Link to="/login" className="lp-btn lp-btn-primary">
                  Login Petugas DISHUB
                </Link>
                <a href="#tentang" className="lp-btn lp-btn-outline">
                  Pelajari Tentang PETENG
                </a>
              </div>

              <div className="lp-hero-highlights">
                <div className="lp-highlight-item">
                  <strong>Pelaporan Berbasis GPS</strong>
                  <span>Titik koordinat dan foto laporan warga terekam langsung ke sistem.</span>
                </div>
                <div className="lp-highlight-item">
                  <strong>Peta Monitoring &amp; Bukti Perbaikan</strong>
                  <span>DISHUB memantau lokasi pada peta dan mendokumentasikan hasil perbaikan.</span>
                </div>
              </div>
            </div>

            <div className="lp-hero-visual">
              <SmartphonePrototype />
            </div>
          </div>
        </section>

        {/* ==================== TENTANG PETENG ==================== */}
        <section id="tentang" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">TENTANG PETENG</span>
              <h2>Mengenal Layanan PETENG-DISHUB</h2>
              <p>
                PETENG (Sistem Pemetaan, Pengaduan, dan Rekomendasi Rute Area Rawan Gelap)
                menghubungkan pelaporan warga di lapangan dengan panel monitoring petugas Dinas
                Perhubungan dalam satu alur kerja yang jelas.
              </p>
            </div>

            <div className="lp-about-grid">
              <article className="lp-card">
                <div className="lp-card-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                </div>
                <h3>Apa Itu PETENG-DISHUB</h3>
                <p>
                  Platform kolaboratif antara masyarakat dan Dinas Perhubungan untuk mendata,
                  memvalidasi, memetakan kondisi Penerangan Jalan Umum (PJU), serta mempublikasikan
                  hasil penanganan perbaikan jalan.
                </p>
              </article>

              <article className="lp-card">
                <div className="lp-card-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2v4" />
                    <path d="M12 18v4" />
                    <path d="m4.93 4.93 2.83 2.83" />
                    <path d="m16.24 16.24 2.83 2.83" />
                    <path d="M2 12h4" />
                    <path d="M18 12h4" />
                    <circle cx="12" cy="12" r="4" />
                  </svg>
                </div>
                <h3>Tujuan Aplikasi</h3>
                <p>
                  Mempercepat identifikasi ruas jalan yang gelap atau mengalami kerusakan lampu,
                  membantu warga memilih rute dengan penerangan lebih baik, serta memastikan setiap
                  perbaikan terdokumentasi dengan bukti nyata.
                </p>
              </article>

              <article className="lp-card">
                <div className="lp-card-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <h3>Manfaat Bagi Masyarakat</h3>
                <p>
                  Warga dapat mengirim laporan gangguan PJU kapan saja lengkap dengan lokasi GPS
                  dan foto, mengakses peta rekomendasi rute malam, dan menerima notifikasi saat
                  laporan selesai ditangani.
                </p>
              </article>

              <article className="lp-card">
                <div className="lp-card-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <path d="M3 9h18" />
                    <path d="M9 21V9" />
                  </svg>
                </div>
                <h3>Manfaat Bagi Petugas DISHUB</h3>
                <p>
                  Petugas memiliki pusat kendali berbasis peta untuk menyaring laporan tervalidasi,
                  mengelola antrean perbaikan, mengunggah foto bukti sesudah perbaikan, dan
                  menerbitkan informasi progres ke warga.
                </p>
              </article>
            </div>

            <div className="lp-issues-panel">
              <div className="lp-issues-head">
                <h3>Permasalahan PJU yang Ditangani</h3>
                <p>Kategori laporan yang dapat dikirim masyarakat melalui aplikasi mobile PETENG:</p>
              </div>
              <div className="lp-issues-grid">
                {PJU_ISSUES.map((issue) => (
                  <div className="lp-issue-card" key={issue.title}>
                    <strong>{issue.title}</strong>
                    <p>{issue.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== ALUR PENGGUNAAN ==================== */}
        <section id="alur" className="lp-section lp-section-alt">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">ALUR PENGGUNAAN APLIKASI</span>
              <h2>Dari Laporan Warga Hingga Selesai Ditangani</h2>
              <p>
                Lima tahapan terstruktur yang menghubungkan pelaporan masyarakat, validasi awal,
                penanganan lapangan DISHUB, hingga notifikasi penyelesaian.
              </p>
            </div>

            <ol className="lp-timeline">
              {WORKFLOW_STEPS.map((item, idx) => (
                <li className="lp-timeline-step" key={item.step}>
                  <div className="lp-step-marker">
                    <span>{idx + 1}</span>
                  </div>
                  <div className="lp-step-card">
                    <span className="lp-step-tag">{item.step}</span>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ==================== BAGIAN PENUTUP ==================== */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-cta-card">
              <div className="lp-cta-copy">
                <span className="lp-eyebrow">MULAI KOLABORASI</span>
                <h2>Bersama Wujudkan Jalan yang Terang dan Nyaman</h2>
                <p>
                  Laporkan kondisi Penerangan Jalan Umum yang bermasalah melalui aplikasi mobile
                  PETENG, atau masuk ke portal operasional DISHUB untuk memantau dan
                  menindaklanjuti laporan masyarakat.
                </p>
              </div>
              <div className="lp-cta-actions">
                <Link to="/login" className="lp-btn lp-btn-primary">
                  Login ke Portal DISHUB
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ==================== FOOTER ==================== */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-grid">
          <div className="lp-footer-brand">
            <div className="lp-brand">
              <img src={logoPeteng} alt="Logo PETENG-DISHUB" className="lp-brand-logo" />
              <div className="lp-brand-text">
                <span className="lp-brand-name">PETENG-DISHUB</span>
                <span className="lp-brand-sub">Dinas Perhubungan Kab. Indramayu</span>
              </div>
            </div>
            <p>
              Sistem Pemetaan, Pengaduan, dan Pemantauan Tindak Lanjut Penerangan Jalan Umum (PJU).
            </p>
          </div>

          <div className="lp-footer-links">
            <h4>Navigasi</h4>
            <a href="#beranda">Beranda</a>
            <a href="#tentang">Tentang PETENG</a>
            <a href="#alur">Alur Penggunaan</a>
            <Link to="/login">Login Petugas</Link>
          </div>

          <div className="lp-footer-info">
            <h4>Informasi Layanan</h4>
            <p>Portal Monitoring &amp; Penanganan PJU</p>
            <p>Dinas Perhubungan Kabupaten Indramayu</p>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>&copy; {new Date().getFullYear()} PETENG-DISHUB. Seluruh hak cipta dilindungi.</span>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
