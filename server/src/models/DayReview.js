import mongoose from 'mongoose';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const dayReviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    date: { type: String, match: datePattern },
    rating: { type: Number, min: 1, max: 5 },
    reflection: { type: String }
  },
  { timestamps: true }
);

dayReviewSchema.index({ user: 1, date: 1 }, { unique: true });

const DayReview = mongoose.model('DayReview', dayReviewSchema);

export default DayReview;
