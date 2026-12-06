import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import CaptchaGate from './components/CaptchaGate'
import ProtectedRoute from './components/ProtectedRoute'
import LandingPage from './pages/LandingPage'
import Login from './pages/Login'
import LaporanWarga from './pages/LaporanWarga'
import PublikasiProgres from './pages/PublikasiProgres'
import MonitoringPeta from './pages/MonitoringPeta'
import Pengaturan from './pages/Pengaturan'

function App() {
  return (
    <BrowserRouter>
      <CaptchaGate>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<Navigate to="/monitoring-peta" replace />} />
          <Route path="/monitoring-peta" element={<ProtectedRoute><MonitoringPeta /></ProtectedRoute>} />
          <Route path="/laporan-warga" element={<ProtectedRoute><LaporanWarga /></ProtectedRoute>} />
          <Route path="/publikasi-progres" element={<ProtectedRoute><PublikasiProgres /></ProtectedRoute>} />
          <Route path="/pengaturan-satgas" element={<ProtectedRoute><Pengaturan /></ProtectedRoute>} />
          <Route path="/pengaturan" element={<ProtectedRoute><Pengaturan /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CaptchaGate>
    </BrowserRouter>
  )
}

export default App
