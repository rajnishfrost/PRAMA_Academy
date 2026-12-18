import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/AuthContext'
import Pagination from '../../components/Pagination'

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'staff', label: 'Staff' },
  { id: 'batch', label: 'Enrolled students' },
  { id: 'signup', label: 'Free users' },
]

// Role / account-type badge for a row
function TypeBadge({ u }) {
  if (u.kind === 'staff') {
    return <span className="text-xs font-medium bg-primary/10 text-primary px-2 py-1 rounded-full">{u.role?.name}</span>
  }
  return u.accountType === 'batch' ? (
    <span className="text-xs font-medium bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full">Student{u.batch?.name ? ` · ${u.batch.name}` : ''}</span>
  ) : (
    <span className="text-xs font-medium bg-gray-100 text-gray-600 px-2 py-1 rounded-full">Free user</span>
  )
}

export default function Users() {
  const { user: currentUser, hasPermission, canSeeStudents } = useAuth()
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', role: '' })
  const [editingId, setEditingId] = useState(null)
  const [editingSuperAdmin, setEditingSuperAdmin] = useState(false)
  const [error, setError] = useState('')

  const canEditStudent = canSeeStudents && hasPermission('students', 'edit')

  const fetchUsers = (p = 1) => {
    const params = new URLSearchParams({ page: p, limit: 10, type: tab })
    if (search.trim()) params.set('search', search.trim())
    return api.get(`/users?${params}`).then((d) => {
      setUsers(d.users)
      setPages(d.pages || 1)
      setPage(d.page || 1)
    }).catch(() => {})
  }

  useEffect(() => {
    api.get('/roles').then((r) => setRoles(r.roles)).catch(() => {})
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchUsers(1).finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const resetForm = () => {
    setShowForm(false)
    setEditingId(null)
    setEditingSuperAdmin(false)
    setForm({ name: '', email: '', password: '', role: '' })
    setError('')
  }

  const startEdit = (u) => {
    setEditingId(u._id)
    setEditingSuperAdmin(u.role?.name === 'Super Admin')
    setForm({ name: u.name, email: u.email, password: '', role: u.role?._id || '' })
    setShowForm(true)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      if (editingId) {
        const payload = { name: form.name, email: form.email, role: form.role }
        if (form.password) payload.password = form.password
        const data = await api.put(`/users/${editingId}`, payload)
        setUsers((prev) => prev.map((x) => x._id === editingId ? data.user : x))
      } else {
        await api.post('/users', form)
        fetchUsers(1)
      }
      resetForm()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleDelete = async (u) => {
    const isStudent = u.kind === 'student'
    if (!confirm(isStudent ? 'Delete this student account? Their homework submissions will also be removed.' : 'Delete this user?')) return
    try {
      await api.delete(isStudent ? `/users/students/${u._id}` : `/users/${u._id}`)
      fetchUsers(page)
    } catch (err) {
      alert(err.message)
    }
  }

  const toggleActive = async (u) => {
    try {
      const url = u.kind === 'student' ? `/users/students/${u._id}` : `/users/${u._id}`
      const data = await api.put(url, { isActive: !u.isActive })
      setUsers((prev) => prev.map((x) => x._id === u._id ? data.user : x))
    } catch (err) {
      alert(err.message)
    }
  }

  // Status pill: Super Admin is always active; your own account can't be toggled
  const statusCell = (u, extra = '') => (
    u.kind === 'staff' && u.role?.name === 'Super Admin' ? (
      <span className={`text-xs font-medium px-2 py-1 rounded-full bg-green-100 text-green-700 ${extra}`}>Active</span>
    ) : (
      <button
        onClick={() => toggleActive(u)}
        disabled={u._id === currentUser?._id}
        className={`text-xs font-medium px-2 py-1 rounded-full ${extra} ${u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}
      >
        {u.isActive ? 'Active' : 'Inactive'}
      </button>
    )
  )

  const actions = (u, cls) => {
    if (u.kind === 'student') {
      return (
        <>
          {canEditStudent && <Link to={`/admin/students/${u._id}/edit`} state={{ from: '/admin/users' }} className={`${cls} text-primary`}>Edit</Link>}
          <button onClick={() => handleDelete(u)} className={`${cls} text-red-500`}>Delete</button>
        </>
      )
    }
    if (u._id === currentUser?._id) return null
    return (
      <>
        <button onClick={() => startEdit(u)} className={`${cls} text-primary`}>Edit</button>
        {u.role?.name !== 'Super Admin' && (
          <button onClick={() => handleDelete(u)} className={`${cls} text-red-500`}>Delete</button>
        )}
      </>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Users</h1>
        <button
          onClick={() => showForm ? resetForm() : setShowForm(true)}
          className="bg-primary hover:bg-primary-dark text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          {showForm ? 'Cancel' : '+ Add Staff User'}
        </button>
      </div>

      {/* Tabs + search */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-5">
        <div className="flex flex-wrap gap-1 bg-white rounded-lg p-1 shadow-sm">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${tab === t.id ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); fetchUsers(1) }} className="flex-1 flex gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email"
            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none" />
          <button className="px-4 py-2 bg-gray-900 text-white text-sm rounded-lg hover:bg-gray-800">Search</button>
        </form>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl p-4 md:p-6 shadow-sm mb-6 space-y-4">
          <h2 className="text-lg font-semibold text-gray-900">{editingId ? 'Edit User' : 'Add New Staff User'}</h2>
          {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Name"
              required
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
            />
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email"
              required
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
            />
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={editingId ? 'New Password (leave blank to keep)' : 'Password'}
              required={!editingId}
              minLength={6}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
            />
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              required
              disabled={editingSuperAdmin}
              className={`px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none ${editingSuperAdmin ? 'bg-gray-100 cursor-not-allowed' : ''}`}
            >
              <option value="">Select Role</option>
              {roles.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
            </select>
          </div>
          <button type="submit" className="bg-primary hover:bg-primary-dark text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors">
            {editingId ? 'Update User' : 'Create User'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : users.length === 0 ? (
        <p className="text-gray-500">No users found.</p>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block bg-white rounded-xl shadow-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="text-left px-6 py-3 font-medium text-gray-500">Name</th>
                  <th className="text-left px-6 py-3 font-medium text-gray-500">Email</th>
                  <th className="text-left px-6 py-3 font-medium text-gray-500">Role / Type</th>
                  <th className="text-left px-6 py-3 font-medium text-gray-500">Status</th>
                  <th className="text-right px-6 py-3 font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={`${u.kind}-${u._id}`} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{u.name}</td>
                    <td className="px-6 py-4 text-gray-500">{u.email}</td>
                    <td className="px-6 py-4"><TypeBadge u={u} /></td>
                    <td className="px-6 py-4">{statusCell(u)}</td>
                    <td className="px-6 py-4 text-right space-x-3 whitespace-nowrap">{actions(u, 'text-xs hover:underline')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {users.map((u) => (
              <div key={`${u.kind}-${u._id}`} className="bg-white rounded-xl shadow-sm p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900 truncate">{u.name}</p>
                    <p className="text-xs text-gray-500 truncate">{u.email}</p>
                  </div>
                  {statusCell(u, 'shrink-0 ml-2')}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                  <TypeBadge u={u} />
                  <div className="flex items-center gap-3">{actions(u, 'text-sm font-medium')}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <Pagination page={page} pages={pages} onPageChange={fetchUsers} />
    </div>
  )
}
