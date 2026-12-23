import { useState } from 'react'
import { useStudentAuth } from '../lib/StudentAuthContext'
import { studentApi } from '../lib/api'
import ProfilePhotoEditor from '../components/ProfilePhotoEditor'

export default function StudentProfile() {
  const { student, setStudent, refresh } = useStudentAuth()

  const [name, setName] = useState(student?.name || '')
  const [savingName, setSavingName] = useState(false)
  const [nameMsg, setNameMsg] = useState('')

  const [curPass, setCurPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirmPass, setConfirmPass] = useState('')
  const [passMsg, setPassMsg] = useState('')
  const [passErr, setPassErr] = useState('')
  const [savingPass, setSavingPass] = useState(false)

  if (!student) return null

  const API = import.meta.env.VITE_API_URL

  const saveName = async (e) => {
    e.preventDefault()
    setNameMsg('')
    setSavingName(true)
    try {
      const data = await studentApi.put('/student-auth/profile', { name })
      setStudent(data.student)
      setNameMsg('Profile updated')
    } catch (err) {
      setNameMsg(err.message)
    } finally {
      setSavingName(false)
    }
  }

  const uploadPhoto = async (blob) => {
    const fd = new FormData()
    fd.append('file', blob, 'avatar.jpg')
    const res = await fetch(`${API}/student-auth/photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${localStorage.getItem('student_token')}` },
      body: fd,
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.message)
    await refresh()
  }

  const changePassword = async (e) => {
    e.preventDefault()
    setPassErr('')
    setPassMsg('')
    if (newPass.length < 6) return setPassErr('New password must be at least 6 characters')
    if (newPass !== confirmPass) return setPassErr('Passwords do not match')
    setSavingPass(true)
    try {
      await studentApi.put('/student-auth/password', { currentPassword: curPass, newPassword: newPass })
      setPassMsg('Password changed successfully')
      setCurPass(''); setNewPass(''); setConfirmPass('')
    } catch (err) {
      setPassErr(err.message)
    } finally {
      setSavingPass(false)
    }
  }

  return (
    <section className="min-h-screen bg-gray-50 pt-28 pb-16 px-4">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">My Profile</h1>

        {/* Identity card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
          <div className="flex items-center gap-4">
            <ProfilePhotoEditor photo={student.photo} name={student.name} onUpload={uploadPhoto} />
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 truncate">{student.name}</p>
              <p className="text-sm text-gray-500 truncate">{student.email}</p>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${student.accountType === 'batch' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                  {student.accountType === 'batch' ? 'Enrolled Student' : 'Free Account'}
                </span>
                {student.batch?.name && (
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">{student.batch.name}</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Edit name */}
        <form onSubmit={saveName} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6 space-y-4">
          <h2 className="font-semibold text-gray-900">Details</h2>
          {nameMsg && <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">{nameMsg}</div>}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input value={student.email} disabled
              className="w-full px-3 py-2.5 border border-gray-200 bg-gray-50 text-gray-500 rounded-lg text-sm outline-none" />
          </div>
          <button type="submit" disabled={savingName}
            className="bg-primary hover:bg-primary-dark text-white font-semibold px-6 py-2.5 rounded-lg transition-colors disabled:opacity-50">
            {savingName ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {/* Change password */}
        <form onSubmit={changePassword} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
          <h2 className="font-semibold text-gray-900">Change Password</h2>
          {passErr && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{passErr}</div>}
          {passMsg && <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">{passMsg}</div>}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Current Password</label>
            <input type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} required
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">New Password</label>
            <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Confirm New Password</label>
            <input type="password" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} required
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          </div>
          <button type="submit" disabled={savingPass}
            className="bg-gray-900 hover:bg-gray-800 text-white font-semibold px-6 py-2.5 rounded-lg transition-colors disabled:opacity-50">
            {savingPass ? 'Updating...' : 'Update Password'}
          </button>
        </form>

      </div>
    </section>
  )
}
