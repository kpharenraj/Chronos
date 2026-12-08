import mongoose from 'mongoose';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const categories = ['Routine', 'College', 'Fitness', 'Study', 'Leisure'];

const taskSessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    date: { type: String, required: true, match: datePattern },
    block: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TimeBlock',
      required: true
    },
    taskId: { type: mongoose.Schema.Types.ObjectId, required: true },
    taskTitle: { type: String, required: true },
    plannedMinutes: { type: Number, required: true, min: 5, max: 600 },
    category: { type: String, enum: categories },
    status: {
      type: String,
      enum: ['active', 'paused', 'done', 'skipped'],
      required: true
    },
    spentSeconds: { type: Number, default: 0, min: 0 },
    lastResumedAt: { type: Date, default: null },
    startedAt: { type: Date, required: true, default: Date.now },
    endedAt: { type: Date, default: null },
    skipReason: { type: String, trim: true }
  },
  { timestamps: true }
);

taskSessionSchema.index(
  { user: 1, date: 1, block: 1, taskId: 1 },
  { unique: true }
);
taskSessionSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

const TaskSession = mongoose.model('TaskSession', taskSessionSchema);

export default TaskSession;
