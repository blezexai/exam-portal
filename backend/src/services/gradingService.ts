import { GradeThreshold } from '../types';
import { AppError } from '../utils/AppError';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function validateGradingScale(scale: GradeThreshold[]): GradeThreshold[] {
  if (!Array.isArray(scale) || scale.length === 0) {
    throw new AppError('Grading scale must contain at least one grade range.', 400, 'INVALID_GRADING_SCALE');
  }

  const sorted = [...scale]
    .map((item) => ({
      ...item,
      minPercentage: round2(item.minPercentage),
      maxPercentage: round2(item.maxPercentage),
    }))
    .sort((a, b) => a.minPercentage - b.minPercentage);

  if (sorted[0].minPercentage !== 0) {
    throw new AppError('Grading scale must start at 0%.', 400, 'INVALID_GRADING_SCALE');
  }

  if (sorted[sorted.length - 1].maxPercentage !== 100) {
    throw new AppError('Grading scale must end at 100%.', 400, 'INVALID_GRADING_SCALE');
  }

  const seenNames = new Set<string>();
  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const normalizedName = cur.name.trim().toLowerCase();
    if (seenNames.has(normalizedName)) {
      throw new AppError(`Duplicate grade name "${cur.name}" in grading scale.`, 400, 'INVALID_GRADING_SCALE');
    }
    seenNames.add(normalizedName);

    if (cur.minPercentage > cur.maxPercentage) {
      throw new AppError(
        `Grade "${cur.name}" has minPercentage greater than maxPercentage.`,
        400,
        'INVALID_GRADING_SCALE'
      );
    }

    if (i > 0) {
      const prev = sorted[i - 1];
      if (cur.minPercentage <= prev.maxPercentage) {
        throw new AppError(
          `Grade "${cur.name}" overlaps with "${prev.name}".`,
          400,
          'INVALID_GRADING_SCALE'
        );
      }
      const gap = round2(cur.minPercentage - prev.maxPercentage);
      if (gap > 0.01) {
        throw new AppError(
          `There is a gap between "${prev.name}" (max ${prev.maxPercentage}%) and "${cur.name}" (min ${cur.minPercentage}%). Use 0.01 increments (e.g., 49.99 and 50).`,
          400,
          'INVALID_GRADING_SCALE'
        );
      }
    }
  }

  // Return sorted highest-to-lowest for display consistency
  return [...sorted].sort((a, b) => b.minPercentage - a.minPercentage);
}

export function resolveGradeForPercentage(
  percentage: number,
  scale: GradeThreshold[]
): GradeThreshold {
  const clamped = Math.min(100, Math.max(0, round2(percentage)));
  const descending = [...scale].sort((a, b) => b.minPercentage - a.minPercentage);

  for (const tier of descending) {
    if (clamped >= tier.minPercentage && clamped <= tier.maxPercentage) {
      return tier;
    }
  }

  // Fallback to nearest threshold by minPercentage
  for (const tier of descending) {
    if (clamped >= tier.minPercentage) {
      return tier;
    }
  }

  return descending[descending.length - 1];
}
