import mongoose from 'mongoose';
import { BLOCK_COLOR_VALUES } from '../../../shared/blockColors.mjs';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const categories = ['Routine', 'College', 'Fitness', 'Study', 'Leisure'];
const hexColorPattern = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i;

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 60 },
  minutes: { type: Number, required: true, min: 5, max: 600, validate: Number.isInteger },
  category: { type: String, enum: categories }
});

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
      enum: categories
    },
    daysOfWeek: [{ type: Number, min: 0, max: 6 }],
    color: {
      type: String,
      default: '#1E40AF',
      validate: {
        validator: (color) => BLOCK_COLOR_VALUES.includes(color) || hexColorPattern.test(color),
        message: 'color must be a palette color or a valid hex value'
      }
    },
    legacyColor: { type: String },
    type: { type: String, enum: ['fixed', 'flexible'], default: 'fixed' },
    tasks: { type: [taskSchema], default: [] },
    note: { type: String, maxlength: 200 }
  },
  { timestamps: true }
);

timeBlockSchema.pre('validate', function setTaskCategoryAndValidateType() {
  for (const task of this.tasks || []) {
    if (!task.category && this.category) {
      task.category = this.category;
    }
  }
  if (this.type === 'fixed' && this.tasks?.length) {
    this.invalidate('tasks', 'Fixed blocks cannot contain tasks');
  }
});

const TimeBlock = mongoose.model('TimeBlock', timeBlockSchema);

export default TimeBlock;
