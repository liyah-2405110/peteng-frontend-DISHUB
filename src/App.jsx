import { useEffect, useState } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import MonitoringPeta from './pages/MonitoringPeta'
import LaporanWarga from './pages/LaporanWarga'
import PublikasiProgres from './pages/PublikasiProgres'
import Pengaturan from './pages/Pengaturan'
import ProtectedRoute from './components/ProtectedRoute'
import { hasValidAuth } from './utils/authStorage'
import { verifyPortalSession } from './services/authService'

function LoginRoute() {
  const [state, setState] = useState(() => (hasValidAuth() ? 'checking' : 'login'))

  useEffect(() => {
    let active = true
    if (!hasValidAuth()) {
      return () => {
        active = false
      }
    }
    verifyPortalSession().then((result) => {
      if (!active) return
      setState(result.valid ? 'redirect' : 'login')
    })
    return () => {
      active = false
    }
  }, [])

  if (state === 'checking') {
    return null
  }
  if (state === 'redirect') {
    return <Navigate to="/monitoring-peta" replace />
  }
  return <Login />
}

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<LoginRoute />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Navigate to="/monitoring-peta" replace />} />
          <Route path="/monitoring-peta" element={<MonitoringPeta />} />
          <Route path="/laporan-warga" element={<LaporanWarga />} />
          <Route path="/publikasi-progres" element={<PublikasiProgres />} />
          <Route path="/pengaturan-satgas" element={<Pengaturan />} />
          <Route path="/pengaturan" element={<Pengaturan />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  )
}

export default App
