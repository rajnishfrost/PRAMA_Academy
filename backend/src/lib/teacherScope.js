import Batch from '../models/Batch.js'

// Super Admin and Admin see everything; everyone else is scoped to the
// batches they teach. Role names are matched case-insensitively.
const ADMIN_ROLES = ['super admin', 'admin']
export function isAdminRole(user) {
  return ADMIN_ROLES.includes(String(user?.role?.name || '').trim().toLowerCase())
}
// Kept for existing callers: "unrestricted" now means any admin role.
export const isSuperAdmin = isAdminRole

// True when the user teaches at least one batch.
export async function teachesBatches(user) {
  if (!user?._id) return false
  return Boolean(await Batch.exists({ teacher: user._id }))
}

// The Students module is for admins, and for teachers who have batches.
export async function canSeeStudents(user) {
  return isAdminRole(user) || teachesBatches(user)
}

// Express middleware form of canSeeStudents().
export async function requireStudentAccess(req, res, next) {
  try {
    if (await canSeeStudents(req.user)) return next()
    res.status(403).json({ message: 'Students are only available to admins and teachers with batches' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
}

// Returns null when the user may see ALL batches (Super Admin / Admin),
// otherwise an array of batch _ids where this user is the assigned teacher.
export async function scopedBatchIds(user) {
  if (isSuperAdmin(user)) return null
  const batches = await Batch.find({ teacher: user._id }).select('_id').lean()
  return batches.map((b) => b._id)
}

// True when the user is allowed to act on the given batch.
export async function canAccessBatch(user, batchId) {
  if (!batchId) return false
  if (isSuperAdmin(user)) return true
  return Boolean(await Batch.exists({ _id: batchId, teacher: user._id }))
}

// Helper: is `batchId` within a scope array returned by scopedBatchIds()?
export function inScope(scope, batchId) {
  if (scope === null) return true // unrestricted
  if (!batchId) return false
  return scope.some((id) => String(id) === String(batchId))
}
