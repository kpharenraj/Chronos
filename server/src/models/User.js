import mongoose from 'mongoose';
import { DEFAULT_TIMEZONE, isValidTimezone } from '../utils/dates.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: { type: String, required: true, minlength: 6 },
    timezone: {
      type: String,
      default: DEFAULT_TIMEZONE,
      validate: {
        validator: isValidTimezone,
        message: 'timezone must be a valid IANA timezone'
      }
    },
    timeFormat: { type: String, enum: ['12h', '24h'], default: '12h' },
    themeMode: { type: String, enum: ['system', 'light', 'dark'], default: 'system' }
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);

export default User;
