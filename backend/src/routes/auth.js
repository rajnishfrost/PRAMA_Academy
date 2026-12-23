import { Router } from 'express'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import User from '../models/User.js'
import Student from '../models/Student.js'
import { authenticate } from '../middleware/auth.js'
import { teachesBatches } from '../lib/teacherScope.js'

const router = Router()

// Rate limiting: max login attempts per IP within the window
const loginAttempts = new Map() // ip -> { count, firstAttempt }
const MAX_ATTEMPTS = 20
const WINDOW_MS = 10 * 60 * 1000 // 10 minutes

function checkLoginRate(ip) {
  const now = Date.now()
  const record = loginAttempts.get(ip)
  if (!record) return { allowed: true }
  if (now - record.firstAttempt > WINDOW_MS) {
    loginAttempts.delete(ip)
    return { allowed: true }
  }
  if (record.count >= MAX_ATTEMPTS) {
    const remainMs = WINDOW_MS - (now - record.firstAttempt)
    const remainMin = Math.ceil(remainMs / 60000)
    return { allowed: false, remainMin }
  }
  return { allowed: true }
}

function recordFailedAttempt(ip) {
  const now = Date.now()
  const record = loginAttempts.get(ip)
  if (!record || now - record.firstAttempt > WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAttempt: now })
  } else {
    record.count++
  }
}

function clearAttempts(ip) {
  loginAttempts.delete(ip)
}

function generateToken(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  })
}

// Student tokens carry a `type: 'student'` claim so admin/student sessions never mix.
function generateStudentToken(student) {
  return jwt.sign({ id: student._id, type: 'student' }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  })
}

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

// Staff user as sent to the client, plus whether they teach any batch
// (the admin UI shows the Students module only to admins and to teachers).
async function staffPayload(user) {
  return { ...user.toJSON(), teachesBatches: await teachesBatches(user) }
}

// Unified login — one entry point for everyone.
// Checks admin/staff users first, then students, and tells the client which
// kind of session it is via `kind` so the frontend can route accordingly.
router.post('/login', async (req, res) => {
  try {
    const ip = req.ip

    const rateCheck = checkLoginRate(ip)
    if (!rateCheck.allowed) {
      return res.status(429).json({
        message: `Too many login attempts. Try again after ${rateCheck.remainMin} minute(s).`,
      })
    }

    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ message: 'Email and password required' })
    const normEmail = String(email).toLowerCase().trim()

    // 1) Admin / staff account (role-based access to the admin portal)
    const user = await User.findOne({ email: normEmail }).populate('role')
    if (user && (await user.comparePassword(password))) {
      if (!user.isActive) return res.status(403).json({ message: 'Account deactivated' })
      clearAttempts(ip)
      return res.json({ kind: 'admin', token: generateToken(user), user: await staffPayload(user) })
    }

    // 2) Student account (signup / batch)
    const student = await Student.findOne({ email: normEmail }).populate('batch')
    if (student && (await student.comparePassword(password))) {
      if (!student.isActive) {
        return res.status(403).json({ message: 'Account deactivated. Please contact Prama Academy.' })
      }
      clearAttempts(ip)
      return res.json({ kind: 'student', token: generateStudentToken(student), student: publicStudent(student) })
    }

    // 3) Neither matched
    recordFailedAttempt(ip)
    const updated = checkLoginRate(ip)
    if (!updated.allowed) {
      return res.status(429).json({
        message: `Too many login attempts. Try again after ${updated.remainMin} minute(s).`,
      })
    }
    return res.status(401).json({ message: 'Invalid email or password' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Get current user
router.get('/me', authenticate, async (req, res) => {
  try {
    res.json({ user: await staffPayload(req.user) })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

/* ---------- My Profile: staff may change their photo, and nothing else ----------
   This is the only self-service write a staff user has. It accepts a single
   image file and touches only `photo` — any other field sent with the request
   is ignored. Name, email, password, role and status are changed by an admin
   in the Users module (PUT /api/users/:id), which refuses self-edits. */
const PROFILE_DIR = 'uploads/profile'
const ALLOWED_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }

const staffPhotoUpload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) {
      fs.mkdirSync(PROFILE_DIR, { recursive: true })
      cb(null, PROFILE_DIR)
    },
    // Name is built server-side from the user id; the client's filename is never used
    filename(req, file, cb) {
      cb(null, `staff-${req.user._id}-${Date.now()}${ALLOWED_EXT[file.mimetype]}`)
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, cb) {
    if (ALLOWED_EXT[file.mimetype]) cb(null, true)
    else cb(new Error('Only JPG, PNG or WEBP images are allowed'))
  },
})

// The browser-sent type can be faked, so check the file's real signature too.
function looksLikeImage(file) {
  const fd = fs.openSync(file.path, 'r')
  const buf = Buffer.alloc(12)
  fs.readSync(fd, buf, 0, 12, 0)
  fs.closeSync(fd)
  const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  const png = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const webp = buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
  return jpg || png || webp
}

function removeFile(p) {
  fs.promises.unlink(p).catch(() => {})
}

router.post('/me/photo', authenticate, (req, res) => {
  staffPhotoUpload.single('file')(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Image exceeds the 5MB limit' })
      return res.status(400).json({ message: err.message })
    }
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' })
    try {
      if (!looksLikeImage(req.file)) {
        removeFile(req.file.path)
        return res.status(400).json({ message: 'That file is not a valid image' })
      }
      const old = req.user.photo
      req.user.photo = `/uploads/profile/${req.file.filename}`
      await req.user.save()
      // Clean up this user's previous staff photo
      if (old && path.basename(old).startsWith(`staff-${req.user._id}-`)) {
        removeFile(path.join(PROFILE_DIR, path.basename(old)))
      }
      res.json({ user: await staffPayload(req.user) })
    } catch (e) {
      removeFile(req.file.path)
      res.status(500).json({ message: e.message })
    }
  })
})

export default router
