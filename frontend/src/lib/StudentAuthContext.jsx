import { createContext, useContext, useState, useEffect } from 'react'
import { studentApi } from './api'
import { useAuth } from './AuthContext'

// Staff roles that get every tool, same as an enrolled student (matched case-insensitively)
const TOOL_STAFF_ROLES = ['super admin', 'admin', 'teacher']
const isToolStaff = (user) => {
  const name = String(user?.role?.name || '').trim().toLowerCase().replace(/s$/, '')
  return TOOL_STAFF_ROLES.includes(name)
}

const StudentAuthContext = createContext(null)

const TOKEN_KEY = 'student_token'

export function StudentAuthProvider({ children }) {
  const [student, setStudent] = useState(null)
  const [loading, setLoading] = useState(true)
  const { user, loading: staffLoading } = useAuth()

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) { setLoading(false); return }
    studentApi.get('/student-auth/me')
      .then((data) => setStudent(data.student))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const data = await studentApi.post('/student-auth/login', { email, password })
    localStorage.setItem(TOKEN_KEY, data.token)
    setStudent(data.student)
    return data.student
  }

  // Hydrate a student session from an already-fetched login response
  // (used by the unified login page, which decides admin vs student).
  const setSession = (s, token) => {
    localStorage.setItem(TOKEN_KEY, token)
    setStudent(s)
  }

  const signup = async (name, email, password) => {
    const data = await studentApi.post('/student-auth/signup', { name, email, password })
    localStorage.setItem(TOKEN_KEY, data.token)
    setStudent(data.student)
    return data.student
  }

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY)
    setStudent(null)
  }

  const refresh = async () => {
    const data = await studentApi.get('/student-auth/me')
    setStudent(data.student)
    return data.student
  }

  const isBatch = student?.accountType === 'batch'
  const isSignup = student?.accountType === 'signup'

  const isStaff = isToolStaff(user)

  // Tool access: Virtual Abacus is public (usable without login). Batch
  // (enrolled) students and staff (Super Admin / Admin / Teacher) get all
  // tools; everyone else (logged-out visitors and free signup accounts)
  // gets the Virtual Abacus only.
  const canUseTool = (toolId) => {
    if (isBatch || isStaff) return true
    return toolId === 'virtual-abacus'
  }

  return (
    <StudentAuthContext.Provider
      value={{ student, setStudent, setSession, loading: loading || staffLoading, login, signup, logout, refresh, isBatch, isSignup, isStaff, canUseTool }}
    >
      {children}
    </StudentAuthContext.Provider>
  )
}

export const useStudentAuth = () => useContext(StudentAuthContext)
