import { TimeBlock } from '../models/index.js';

const days = {
  all: [0, 1, 2, 3, 4, 5, 6],
  mondayToSaturday: [1, 2, 3, 4, 5, 6],
  sundayMondayWednesdayFriday: [0, 1, 3, 5],
  tuesdayThursdaySaturday: [2, 4, 6]
};

const categoryColors = {
  Routine: '#4caf50',
  College: '#2196f3',
  Fitness: '#f44336',
  Study: '#9c27b0',
  Leisure: '#ff9800'
};

const timetable = [
  {
    title: 'Wake up, bath and breakfast',
    startTime: '06:00',
    endTime: '07:45',
    category: 'Routine',
    daysOfWeek: days.all
  },
  {
    title: 'College and travel',
    startTime: '07:45',
    endTime: '18:00',
    category: 'College',
    daysOfWeek: days.mondayToSaturday
  },
  {
    title: 'Workout: MMA, real strength, flexibility, calisthenics',
    startTime: '18:00',
    endTime: '19:00',
    category: 'Fitness',
    daysOfWeek: days.all
  },
  {
    title: 'DSA practice',
    startTime: '19:00',
    endTime: '20:00',
    category: 'Study',
    daysOfWeek: days.all
  },
  {
    title: 'GATE prep',
    startTime: '20:00',
    endTime: '21:00',
    category: 'Study',
    daysOfWeek: days.sundayMondayWednesdayFriday
  },
  {
    title: 'Project skills',
    startTime: '20:00',
    endTime: '21:00',
    category: 'Study',
    daysOfWeek: days.tuesdayThursdaySaturday
  },
  {
    title: 'Dinner and college work',
    startTime: '21:00',
    endTime: '22:00',
    category: 'Routine',
    daysOfWeek: days.all
  },
  {
    title: 'Free time then sleep',
    startTime: '22:00',
    endTime: '23:00',
    category: 'Leisure',
    daysOfWeek: days.all
  }
];

export async function seedTimetable(userId) {
  const blocks = timetable.map((block) => ({
    ...block,
    user: userId,
    color: categoryColors[block.category]
  }));

  return TimeBlock.insertMany(blocks);
}
