import { Navigate } from 'react-router-dom'
import { hasValidAuth } from '../utils/authStorage'

function ProtectedRoute({ children }) {
  if (!hasValidAuth()) {
    return <Navigate to="/login" replace />
  }

  return children
}

export default ProtectedRoute