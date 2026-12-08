import { CATEGORY_BLOCK_COLORS } from '../../../shared/blockColors.mjs';

const weekdays = [1, 2, 3, 4, 5, 6];

function fixed(title, startTime, endTime, category, daysOfWeek) {
  return {
    title,
    startTime,
    endTime,
    category,
    daysOfWeek,
    color: CATEGORY_BLOCK_COLORS[category],
    type: 'fixed',
    tasks: []
  };
}

export const templates = {
  blank: { id: 'blank', name: 'Blank', blocks: [] },
  student: {
    id: 'student',
    name: 'Student',
    blocks: [
      fixed('Bath, breakfast and mobility training', '06:00', '07:45', 'Routine', weekdays),
      fixed('Travel to college', '07:45', '09:00', 'College', weekdays),
      fixed('College', '09:00', '16:20', 'College', weekdays),
      fixed('Return home', '16:20', '17:30', 'College', weekdays),
      fixed('Relax', '17:30', '18:00', 'Leisure', weekdays),
      {
        title: 'Evening',
        startTime: '18:00',
        endTime: '23:00',
        category: 'Study',
        daysOfWeek: weekdays,
        color: CATEGORY_BLOCK_COLORS.Study,
        type: 'flexible',
        tasks: [
          { title: 'DSA', minutes: 60, category: 'Study' },
          { title: 'GATE preparation', minutes: 60, category: 'Study' },
          { title: 'Exercise', minutes: 60, category: 'Fitness' },
          { title: 'College work', minutes: 30, category: 'College' },
          { title: 'Dinner', minutes: 30, category: 'Routine' },
          { title: 'Enjoyment', minutes: 60, category: 'Leisure' }
        ]
      },
      fixed('Wake up', '10:00', '10:30', 'Routine', [0]),
      fixed('Cook breakfast', '10:30', '11:30', 'Routine', [0]),
      fixed('Learn driving', '11:30', '13:30', 'Study', [0]),
      fixed('HDevs project', '14:00', '17:00', 'Study', [0])
    ]
  }
};

export default templates;
