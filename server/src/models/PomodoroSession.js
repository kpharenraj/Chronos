import mongoose from 'mongoose';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const pomodoroSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    cycleId: { type: String, required: true, trim: true },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    minutes: { type: Number, required: true, min: 1, max: 120 },
    date: { type: String, required: true, match: datePattern }
  },
  { timestamps: true }
);

pomodoroSessionSchema.index({ user: 1, cycleId: 1 }, { unique: true });

const PomodoroSession = mongoose.model('PomodoroSession', pomodoroSessionSchema);

export default PomodoroSession;
