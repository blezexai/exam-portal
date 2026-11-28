import { describe, it, expect } from 'vitest';
import { computeExamEvaluation } from '../src/services/evaluationService';
import { resolveGradeForPercentage, validateGradingScale } from '../src/services/gradingService';
import { DEFAULT_GRADING_SCALE } from '../src/models/SystemSettings';

describe('Scoring & Grading Engine Unit Tests', () => {
  const sampleQuestions = [
    { questionId: 'q1', questionCode: 'Q1', questionText: 'Q1', correctAnswer: 'A' as const, marks: 2 },
    { questionId: 'q2', questionCode: 'Q2', questionText: 'Q2', correctAnswer: 'B' as const, marks: 2 },
    { questionId: 'q3', questionCode: 'Q3', questionText: 'Q3', correctAnswer: 'C' as const, marks: 1.5 },
    { questionId: 'q4', questionCode: 'Q4', questionText: 'Q4', correctAnswer: 'D' as const, marks: 2.5, negativeMarks: 0.5 },
  ];

  it('calculates whole and decimal scores accurately without negative marking', () => {
    const result = computeExamEvaluation({
      questions: sampleQuestions,
      answers: [
        { questionId: 'q1', selectedAnswer: 'A' }, // +2
        { questionId: 'q2', selectedAnswer: 'C' }, // wrong, 0 penalty
        { questionId: 'q3', selectedAnswer: 'C' }, // +1.5
        { questionId: 'q4', selectedAnswer: null }, // skipped
      ],
      totalExamMarks: 8,
      passingMarks: 3.5,
      negativeMarkingEnabled: false,
      defaultNegativeMarksPerQuestion: 0.25,
      gradingScale: DEFAULT_GRADING_SCALE,
    });

    expect(result.correctCount).toBe(2);
    expect(result.incorrectCount).toBe(1);
    expect(result.unansweredCount).toBe(1);
    expect(result.attemptedCount).toBe(3);
    expect(result.marksObtained).toBe(3.5);
    expect(result.percentage).toBe(43.75);
    expect(result.grade).toBe('B');
    expect(result.passed).toBe(true);
  });

  it('applies exam-level and question-level negative marking only on incorrect answers', () => {
    const result = computeExamEvaluation({
      questions: sampleQuestions,
      answers: [
        { questionId: 'q1', selectedAnswer: 'A' }, // +2
        { questionId: 'q2', selectedAnswer: 'D' }, // -0.25 (default)
        { questionId: 'q3', selectedAnswer: null }, // 0 (unanswered never penalized)
        { questionId: 'q4', selectedAnswer: 'A' }, // -0.5 (question override)
      ],
      totalExamMarks: 8,
      passingMarks: 4,
      negativeMarkingEnabled: true,
      defaultNegativeMarksPerQuestion: 0.25,
      gradingScale: DEFAULT_GRADING_SCALE,
    });

    expect(result.marksObtained).toBe(1.25);
    expect(result.percentage).toBe(15.63);
    expect(result.grade).toBe('Needs Improvement');
    expect(result.passed).toBe(false);
  });

  it('maps 40-mark exam thresholds exactly to configured grading tiers', () => {
    expect(resolveGradeForPercentage((36 / 40) * 100, DEFAULT_GRADING_SCALE).name).toBe('A+');
    expect(resolveGradeForPercentage((30 / 40) * 100, DEFAULT_GRADING_SCALE).name).toBe('A');
    expect(resolveGradeForPercentage((20 / 40) * 100, DEFAULT_GRADING_SCALE).name).toBe('B+');
    expect(resolveGradeForPercentage((15 / 40) * 100, DEFAULT_GRADING_SCALE).name).toBe('B');
    expect(resolveGradeForPercentage((14 / 40) * 100, DEFAULT_GRADING_SCALE).name).toBe('Needs Improvement');
  });

  it('rejects grading scales with gaps or overlaps', () => {
    expect(() =>
      validateGradingScale([
        { name: 'Pass', minPercentage: 50, maxPercentage: 100, description: '', color: '#059669', isPassing: true },
        { name: 'Fail', minPercentage: 0, maxPercentage: 40, description: '', color: '#dc2626', isPassing: false },
      ])
    ).toThrow(/gap/i);

    expect(() =>
      validateGradingScale([
        { name: 'High', minPercentage: 40, maxPercentage: 100, description: '', color: '#059669', isPassing: true },
        { name: 'Low', minPercentage: 0, maxPercentage: 50, description: '', color: '#dc2626', isPassing: false },
      ])
    ).toThrow(/overlaps/i);
  });
});
