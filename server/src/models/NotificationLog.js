import mongoose from 'mongoose';

const notificationLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  key: { type: String, required: true },
  sentAt: { type: Date, required: true, default: Date.now }
});

notificationLogSchema.index({ user: 1, key: 1 }, { unique: true });
notificationLogSchema.index({ sentAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

const NotificationLog = mongoose.model('NotificationLog', notificationLogSchema);

export default NotificationLog;
