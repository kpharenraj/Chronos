import mongoose from 'mongoose';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeBlockSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: { type: String, required: true },
    startTime: { type: String, match: timePattern },
    endTime: { type: String, match: timePattern },
    category: {
      type: String,
      enum: ['Routine', 'College', 'Fitness', 'Study', 'Leisure']
    },
    daysOfWeek: [{ type: Number, min: 0, max: 6 }],
    color: { type: String, default: '#1976d2' }
  },
  { timestamps: true }
);

const TimeBlock = mongoose.model('TimeBlock', timeBlockSchema);

export default TimeBlock;
