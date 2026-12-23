import { Router } from 'express'
import User from '../models/User.js'
import Role from '../models/Role.js'
import Student from '../models/Student.js'
import Submission from '../models/Submission.js'
import { authenticate } from '../middleware/auth.js'
import { checkPermission } from '../middleware/rbac.js'

const router = Router()

// List everyone: staff users, enrolled (batch) students and free signups.
// ?type=all|staff|batch|signup (default all), ?search=, ?page=, ?limit=
// Each row carries `kind`: 'staff' or 'student'.
const escapeRx = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

router.get('/', authenticate, checkPermission('users', 'read'), async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10))
    const skip = (page - 1) * limit
    const type = ['staff', 'batch', 'signup'].includes(req.query.type) ? req.query.type : 'all'

    const search = String(req.query.search || '').trim()
    const textFilter = search ? { $or: [{ name: new RegExp(escapeRx(search), 'i') }, { email: new RegExp(escapeRx(search), 'i') }] } : {}

    const wantStaff = type === 'all' || type === 'staff'
    const wantStudents = type !== 'staff'
    const studentFilter = { ...textFilter }
    if (type === 'batch' || type === 'signup') studentFilter.accountType = type

    // Fetch enough of each list to cover this page, merge by newest, then slice.
    const take = skip + limit
    const [staff, staffTotal, students, studentTotal] = await Promise.all([
      wantStaff ? User.find(textFilter).populate('role').sort('-createdAt').limit(take) : [],
      wantStaff ? User.countDocuments(textFilter) : 0,
      wantStudents ? Student.find(studentFilter).populate('batch', 'name').sort('-createdAt').limit(take) : [],
      wantStudents ? Student.countDocuments(studentFilter) : 0,
    ])

    const rows = [
      ...staff.map((u) => ({ ...u.toJSON(), kind: 'staff' })),
      ...students.map((s) => ({ ...s.toJSON(), kind: 'student' })),
    ]
      .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))
      .slice(skip, skip + limit)

    const total = staffTotal + studentTotal
    res.json({ users: rows, total, page, pages: Math.ceil(total / limit) })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Activate / deactivate a student account from the Users module
router.put('/students/:id', authenticate, checkPermission('users', 'edit'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id)
    if (!student) return res.status(404).json({ message: 'Student not found' })
    if (req.body.isActive !== undefined) student.isActive = Boolean(req.body.isActive)
    await student.save()
    await student.populate('batch', 'name')
    res.json({ user: { ...student.toJSON(), kind: 'student' } })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Delete a student account (and their homework submissions) from the Users module
router.delete('/students/:id', authenticate, checkPermission('users', 'delete'), async (req, res) => {
  try {
    const student = await Student.findById(req.params.id)
    if (!student) return res.status(404).json({ message: 'Student not found' })
    await Submission.deleteMany({ student: student._id })
    await student.deleteOne()
    res.json({ message: 'Student deleted' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Create user
router.post('/', authenticate, checkPermission('users', 'write'), async (req, res) => {
  try {
    const { name, email, password, role: roleId } = req.body
    if (!name || !email || !password || !roleId) {
      return res.status(400).json({ message: 'All fields required' })
    }

    const role = await Role.findById(roleId)
    if (!role) return res.status(400).json({ message: 'Invalid role' })

    const user = await User.create({ name, email, password, role: roleId })
    await user.populate('role')
    res.status(201).json({ user: { ...user.toJSON(), kind: 'staff' } })
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ message: 'Email already exists' })
    res.status(500).json({ message: err.message })
  }
})

// Update user
router.put('/:id', authenticate, checkPermission('users', 'edit'), async (req, res) => {
  try {
    // Staff can't edit their own account here (name, email, role, status...).
    // Their only self-service change is the photo, via POST /api/auth/me/photo.
    if (req.params.id === req.user._id.toString() && req.user.role?.name !== 'Super Admin') {
      return res.status(403).json({ message: 'You cannot edit your own account. You can only change your photo from My Profile.' })
    }

    const user = await User.findById(req.params.id).populate('role')
    if (!user) return res.status(404).json({ message: 'User not found' })

    const { name, email, password, role: roleId, isActive } = req.body

    // Protect Super Admin from role change and deactivation
    if (user.role?.name === 'Super Admin') {
      if (roleId && roleId !== user.role._id.toString()) {
        return res.status(403).json({ message: 'Cannot change Super Admin role' })
      }
      if (isActive === false) {
        return res.status(403).json({ message: 'Cannot deactivate Super Admin' })
      }
    }

    if (name) user.name = name
    if (email) user.email = email
    if (password) user.password = password
    if (roleId) user.role = roleId
    if (isActive !== undefined) user.isActive = isActive
    await user.save()
    await user.populate('role')

    res.json({ user: { ...user.toJSON(), kind: 'staff' } })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Delete user
router.delete('/:id', authenticate, checkPermission('users', 'delete'), async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot delete yourself' })
    }
    const user = await User.findById(req.params.id).populate('role')
    if (!user) return res.status(404).json({ message: 'User not found' })
    if (user.role?.name === 'Super Admin') {
      return res.status(403).json({ message: 'Cannot delete Super Admin user' })
    }
    await user.deleteOne()
    res.json({ message: 'User deleted' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

export default router
