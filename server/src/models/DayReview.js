import mongoose from 'mongoose';
import { isValidDateStr } from '../utils/dates.js';

const dayReviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    date: {
      type: String,
      validate: {
        validator: isValidDateStr,
        message: 'date must be a valid YYYY-MM-DD date'
      }
    },
    rating: { type: Number, min: 1, max: 5 },
    reflection: { type: String }
  },
  { timestamps: true }
);

dayReviewSchema.index({ user: 1, date: 1 }, { unique: true });

const DayReview = mongoose.model('DayReview', dayReviewSchema);

export default DayReview;
