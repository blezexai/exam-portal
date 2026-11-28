import { ExamAttempt } from '../models/ExamAttempt';
import { finalizeAndEvaluateAttempt } from '../services/attemptService';

let timer: NodeJS.Timeout | null = null;

export async function sweepExpiredAttempts(): Promise<number> {
  const now = new Date();
  const expired = await ExamAttempt.find({
    status: 'in_progress',
    serverDeadline: { $lt: now },
  })
    .select('_id')
    .limit(50)
    .lean();

  let count = 0;
  for (const attempt of expired) {
    try {
      await finalizeAndEvaluateAttempt(String(attempt._id), 'auto_timeout');
      count += 1;
    } catch (err) {
      console.error(`[AttemptExpiryJob] Failed finalizing attempt ${attempt._id}:`, err);
    }
  }
  return count;
}

export function startAttemptExpiryJob(intervalMs = 30000): void {
  if (timer) return;
  timer = setInterval(() => {
    sweepExpiredAttempts().catch((err) =>
      console.error('[AttemptExpiryJob] Sweep error:', err)
    );
  }, intervalMs);
  if (timer.unref) timer.unref();
}

export function stopAttemptExpiryJob(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
