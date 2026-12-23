import { useState } from 'react'
import { useAuth } from '../../lib/AuthContext'
import ProfilePhotoEditor from '../../components/ProfilePhotoEditor'

// My Profile for staff (teachers, admins...). The ONLY thing a staff user can
// change here is their photo (pencil button on the avatar, same as students).
// Name, email and role are read-only — the backend enforces this too:
// POST /auth/me/photo only touches the photo, and PUT /users/:id refuses self-edits.
export default function StaffProfile() {
  const { user, setUser } = useAuth()
  const [msg, setMsg] = useState('')

  if (!user) return null
  const API = import.meta.env.VITE_API_URL

  const uploadPhoto = async (blob) => {
    setMsg('')
    const fd = new FormData()
    fd.append('file', blob, 'avatar.jpg')
    const res = await fetch(`${API}/auth/me/photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      body: fd,
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.message)
    setUser(data.user)
    setMsg('Photo updated')
  }

  const readOnly = 'w-full px-3 py-2.5 border border-gray-200 bg-gray-50 text-gray-500 rounded-lg text-sm outline-none cursor-not-allowed'

  return (
    <div className="max-w-2xl">
      <h1 className="text-xl md:text-2xl font-bold text-gray-900 mb-6">My Profile</h1>

      {msg && <div className="mb-4 p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">{msg}</div>}

      {/* Identity card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
        <div className="flex items-center gap-4">
          <ProfilePhotoEditor photo={user.photo} name={user.name} onUpload={uploadPhoto} />
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 truncate">{user.name}</p>
            <p className="text-sm text-gray-500 truncate">{user.email}</p>
            {user.role?.name && (
              <span className="inline-block mt-1 text-xs font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">{user.role.name}</span>
            )}
          </div>
        </div>
      </div>

      {/* Details (read-only) */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
        <h2 className="font-semibold text-gray-900">Details</h2>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
          <input value={user.name || ''} disabled className={readOnly} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input value={user.email || ''} disabled className={readOnly} />
        </div>
        <p className="text-xs text-gray-500">To change your name, email, password or role, please contact an administrator.</p>
      </div>
    </div>
  )
}
