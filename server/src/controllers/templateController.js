import { TimeBlock } from '../models/index.js';
import { hasBlockOverlap } from './blockController.js';
import { templates } from '../utils/templates.js';

function hasSameSchedule(left, right) {
  const leftDays = [...(left.daysOfWeek || [])].sort((a, b) => a - b);
  const rightDays = [...(right.daysOfWeek || [])].sort((a, b) => a - b);
  return left.title === right.title
    && left.startTime === right.startTime
    && left.endTime === right.endTime
    && leftDays.length === rightDays.length
    && leftDays.every((day, index) => day === rightDays[index]);
}

export async function listTemplates(req, res) {
  return res.status(200).json(Object.values(templates).map((template) => ({
    id: template.id,
    name: template.name,
    blockCount: template.blocks.length
  })));
}

export async function applyTemplate(req, res, next) {
  try {
    const { template: templateId, mode, confirm } = req.body;
    const template = templates[templateId];
    if (!template) {
      return res.status(400).json({ message: 'template is not available' });
    }
    if (!['append', 'replace'].includes(mode)) {
      return res.status(400).json({ message: 'mode must be append or replace' });
    }
    if (mode === 'replace' && confirm !== true) {
      return res.status(400).json({ message: 'replace requires confirm: true' });
    }

    const userId = req.user._id;
    const existing = await TimeBlock.find({ user: userId });
    const removed = mode === 'replace' ? existing.map((block) => block.toObject()) : [];
    const planned = mode === 'replace' ? [] : [...existing];
    const additions = [];
    let skipped = 0;
    for (const candidate of template.blocks) {
      if (planned.some((block) => hasSameSchedule(block, candidate))) {
        skipped += 1;
        continue;
      }
      if (planned.some((block) => hasBlockOverlap(
        block,
        candidate.daysOfWeek,
        candidate.startTime,
        candidate.endTime
      ))) {
        return res.status(400).json({
          message: `Template block "${candidate.title}" overlaps an existing block`
        });
      }
      additions.push(candidate);
      planned.push(candidate);
    }

    if (mode === 'replace' && existing.length) {
      await TimeBlock.deleteMany({ user: userId });
    }
    if (additions.length) {
      await TimeBlock.insertMany(additions.map((block) => ({ ...block, user: userId })));
    }
    const blocks = await TimeBlock.find({ user: userId }).sort({ startTime: 1 });
    return res.status(200).json({
      blocks,
      skipped,
      ...(mode === 'replace' ? { removed } : {})
    });
  } catch (error) {
    return next(error);
  }
}
