import dayjs from 'dayjs';
import { todayStr, DEFAULT_TIMEZONE } from './time.js';

export const quotes = [
  'Small steps, repeated daily, travel far.',
  'Discipline makes tomorrow easier.',
  'A little progress is still progress.',
  'Consistency beats intensity that fades.',
  'Keep the promise you made to yourself.',
  'Begin where you are; continue from there.',
  'Good habits make hard days manageable.',
  'Show up, even if you start small.',
  'Focus on the next useful step.',
  'Patient effort builds lasting change.',
  'Make today count in a quiet way.',
  'Practice turns intention into ability.',
  'Steady work creates strong results.',
  'Do the work; let progress follow.',
  'Your routine is a vote for your future.',
  'One focused hour can change a day.',
  'Return to the task, one more time.',
  'Progress grows where attention goes.',
  'Choose the habit, not the excuse.',
  'Keep going; consistency compounds.',
  'Start with care, finish with pride.',
  'A clear goal deserves a steady effort.',
  'Make the useful choice again today.',
  'Build momentum with one completed step.',
  'The routine matters on ordinary days.',
  'Do less, consistently; achieve more.',
  'A calm effort is still a powerful effort.',
  'Small commitments strengthen self-trust.',
  'Keep your focus close and your goal clear.',
  'Today is another chance to practice.'
];

export function getDailyQuote(date = todayStr(DEFAULT_TIMEZONE)) {
  const currentDate = dayjs.utc(date).startOf('day');
  const firstDay = currentDate.startOf('year');
  const dayIndex = currentDate.diff(firstDay, 'day');
  return quotes[dayIndex % quotes.length];
}
