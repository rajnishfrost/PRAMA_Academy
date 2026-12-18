import mongoose from 'mongoose'

const batchSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  courses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }],
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  isActive: { type: Boolean, default: true },
  // Invite link: /join/<shareToken>. No time limit — it works until an admin
  // expires it, which clears the token so the old link can never work again.
  shareToken: { type: String, unique: true, sparse: true },
}, { timestamps: true })

export default mongoose.model('Batch', batchSchema)
