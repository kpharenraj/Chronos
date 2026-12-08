import mongoose from 'mongoose';

const goalSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: { type: String, required: true },
    type: { type: String, enum: ['daily', 'weekly', 'monthly'] },
    target: { type: Number, required: true, min: 1 },
    progress: { type: Number, default: 0 },
    unit: { type: String },
    deadline: { type: String }
  },
  { timestamps: true }
);

const Goal = mongoose.model('Goal', goalSchema);

export default Goal;
