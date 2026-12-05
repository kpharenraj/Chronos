import mongoose from 'mongoose';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const blockLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    date: { type: String, match: datePattern },
    block: { type: mongoose.Schema.Types.ObjectId, ref: 'TimeBlock' },
    status: {
      type: String,
      enum: ['done', 'skipped', 'pending'],
      default: 'pending'
    },
    note: { type: String }
  },
  { timestamps: true }
);

blockLogSchema.index({ user: 1, date: 1, block: 1 }, { unique: true });

const BlockLog = mongoose.model('BlockLog', blockLogSchema);

export default BlockLog;
