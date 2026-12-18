import { Router } from 'express'
import Batch from '../models/Batch.js'
import { authenticateStudent } from '../middleware/studentAuth.js'

// Public side of batch invite links (/join/:token on the website).
const router = Router()

const UNAVAILABLE = 'This invite link has expired or is no longer valid. Please ask Prama Academy for a new one.'

async function findBatch(token) {
  if (!token || typeof token !== 'string') return null
  return Batch.findOne({ shareToken: token, isActive: true }).populate('courses', 'name')
}

// What the link points to — anyone can look, so the page can show the batch name
router.get('/:token', async (req, res) => {
  try {
    const batch = await findBatch(req.params.token)
    if (!batch) return res.status(404).json({ message: UNAVAILABLE })
    res.json({
      batch: {
        name: batch.name,
        description: batch.description,
        courses: (batch.courses || []).map((c) => c.name),
      },
    })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Join — the student must be logged in
router.post('/:token', authenticateStudent, async (req, res) => {
  try {
    const batch = await findBatch(req.params.token)
    if (!batch) return res.status(404).json({ message: UNAVAILABLE })

    const student = req.student
    const current = student.batch?._id || student.batch
    if (student.accountType === 'batch' && current) {
      if (String(current) === String(batch._id)) {
        return res.json({ joined: false, alreadyMember: true, student: publicStudent(student) })
      }
      return res.status(409).json({
        message: `You are already enrolled in "${student.batch?.name || 'another batch'}". Please contact Prama Academy to change batch.`,
      })
    }

    student.batch = batch._id
    student.accountType = 'batch'
    await student.save()
    await student.populate('batch')
    res.json({ joined: true, student: publicStudent(student) })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Same shape as /student-auth/me
function publicStudent(s) {
  return {
    _id: s._id,
    name: s.name,
    email: s.email,
    photo: s.photo,
    accountType: s.accountType,
    batch: s.batch || null,
    isActive: s.isActive,
  }
}

export default router
