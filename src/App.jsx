import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import { hasValidAuth } from './utils/authStorage'
import Login from './pages/Login'
import LaporanWarga from './pages/LaporanWarga'
import PublikasiProgres from './pages/PublikasiProgres'
import MonitoringPeta from './pages/MonitoringPeta'
import Pengaturan from './pages/Pengaturan'

function LoginRoute() {
  if (hasValidAuth()) {
    return <Navigate to="/monitoring-peta" replace />
  }
  return <Login />
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LoginRoute />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/dashboard" element={<ProtectedRoute><Navigate to="/monitoring-peta" replace /></ProtectedRoute>} />
        <Route path="/monitoring-peta" element={<ProtectedRoute><MonitoringPeta /></ProtectedRoute>} />
        <Route path="/laporan-warga" element={<ProtectedRoute><LaporanWarga /></ProtectedRoute>} />
        <Route path="/publikasi-progres" element={<ProtectedRoute><PublikasiProgres /></ProtectedRoute>} />
        <Route path="/pengaturan-satgas" element={<ProtectedRoute><Pengaturan /></ProtectedRoute>} />
        <Route path="/pengaturan" element={<ProtectedRoute><Pengaturan /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
