import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/AuthContext'

export default function AdminBatches() {
  const [batches, setBatches] = useState([])
  const [loading, setLoading] = useState(true)
  const { hasPermission, isSuperAdmin } = useAuth()

  const canWrite = isSuperAdmin || hasPermission('batches', 'write')
  const canDelete = isSuperAdmin || hasPermission('batches', 'delete')
  const canShare = isSuperAdmin || hasPermission('batches', 'edit')
  const [shareBatch, setShareBatch] = useState(null) // batch whose invite dialog is open

  const fetchBatches = () => {
    setLoading(true)
    api.get('/batches').then((d) => setBatches(d.batches)).catch(() => {}).finally(() => setLoading(false))
  }
  useEffect(() => { fetchBatches() }, [])

  const handleDelete = async (id) => {
    if (!confirm('Delete this batch?')) return
    try { await api.delete(`/batches/${id}`); fetchBatches() }
    catch (err) { alert(err.message) }
  }

  if (loading) return <p className="text-gray-500">Loading...</p>

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Batches</h1>
        {canWrite && (
          <Link to="/admin/batches/new" className="bg-primary hover:bg-primary-dark text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">+ Add Batch</Link>
        )}
      </div>

      {batches.length === 0 ? (
        <p className="text-gray-500">No batches yet. Create one to group enrolled students.</p>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Batch</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Teacher</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Courses</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Students</th>
                <th className="text-left px-5 py-3 font-medium text-gray-500">Status</th>
                <th className="text-right px-5 py-3 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {batches.map((b) => (
                <tr key={b._id} className="hover:bg-gray-50">
                  <td className="px-5 py-4">
                    <span className="font-medium text-gray-900">{b.name}</span>
                    {b.description && <p className="text-xs text-gray-500 line-clamp-1">{b.description}</p>}
                  </td>
                  <td className="px-5 py-4 text-gray-500">{b.teacher?.name || '-'}</td>
                  <td className="px-5 py-4 text-gray-500">{b.courses?.length ? b.courses.map((c) => c.name).join(', ') : '-'}</td>
                  <td className="px-5 py-4 text-gray-700">{b.studentCount}</td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${b.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{b.isActive ? 'Active' : 'Inactive'}</span>
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    {canShare && (
                      <button onClick={() => setShareBatch(b)} className="text-primary hover:underline text-xs mr-3">
                        Share{b.shareToken && <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-green-500 align-middle" title="Invite link is live" />}
                      </button>
                    )}
                    <Link to={`/admin/batches/${b._id}/edit`} className="text-primary hover:underline text-xs">Edit</Link>
                    {canDelete && <button onClick={() => handleDelete(b._id)} className="text-red-500 hover:underline text-xs ml-3">Delete</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {shareBatch && (
        <ShareDialog
          batch={shareBatch}
          onClose={() => setShareBatch(null)}
          onChange={(token) => {
            setBatches((prev) => prev.map((x) => (x._id === shareBatch._id ? { ...x, shareToken: token } : x)))
            setShareBatch((prev) => ({ ...prev, shareToken: token }))
          }}
        />
      )}
    </div>
  )
}

// Invite link for one batch. The link never expires by itself — only when
// an admin clicks "Expire link". Creating a link again gives a new URL.
function ShareDialog({ batch, onClose, onChange }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const url = batch.shareToken ? `${window.location.origin}/join/${batch.shareToken}` : ''

  const create = async () => {
    setBusy(true); setError('')
    try { const d = await api.post(`/batches/${batch._id}/share`, {}); onChange(d.shareToken) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  const expire = async () => {
    if (!confirm('Expire this link? Anyone who opens it will no longer be able to join. Students already in the batch stay in it.')) return
    setBusy(true); setError('')
    try { await api.delete(`/batches/${batch._id}/share`); onChange(null) }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }

  const copy = async () => {
    try { await navigator.clipboard.writeText(url) } catch { /* fall back to manual select */ }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-1">
          <h2 className="text-lg font-semibold text-gray-900">Share “{batch.name}”</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700" aria-label="Close">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          Students who open this link sign in (or create an account) and join this batch. The link stays active until you expire it.
        </p>
        {!batch.isActive && (
          <p className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg">This batch is inactive, so the link won't work until you make the batch active again.</p>
        )}
        {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}

        {url ? (
          <>
            <div className="flex gap-2">
              <input readOnly value={url} onFocus={(e) => e.target.select()}
                className="flex-1 min-w-0 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 text-gray-700 outline-none" />
              <button onClick={copy} className="bg-primary hover:bg-primary-dark text-white text-sm font-semibold px-4 py-2 rounded-lg whitespace-nowrap">
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <div className="flex items-center justify-between mt-5">
              <span className="text-xs font-medium text-green-700 bg-green-100 px-2 py-1 rounded-full">Link is live</span>
              <button onClick={expire} disabled={busy} className="text-sm font-medium text-red-600 hover:text-red-700 disabled:opacity-50">
                {busy ? 'Expiring...' : 'Expire link'}
              </button>
            </div>
          </>
        ) : (
          <button onClick={create} disabled={busy}
            className="w-full bg-primary hover:bg-primary-dark text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-50">
            {busy ? 'Creating...' : 'Create share link'}
          </button>
        )}
      </div>
    </div>
  )
}
