import { GradeThreshold, OptionKey } from '../types';
import { resolveGradeForPercentage, round2 } from './gradingService';

export interface EvaluatableQuestion {
  questionId: string;
  questionCode: string;
  questionText: string;
  correctAnswer: OptionKey;
  marks: number;
  negativeMarks?: number;
}

export interface EvaluatableAnswer {
  questionId: string;
  selectedAnswer: OptionKey | null;
  timeSpentSeconds?: number;
}

export interface EvaluationInput {
  questions: EvaluatableQuestion[];
  answers: EvaluatableAnswer[];
  totalExamMarks: number;
  passingMarks: number;
  negativeMarkingEnabled: boolean;
  defaultNegativeMarksPerQuestion: number;
  gradingScale: GradeThreshold[];
}

export interface EvaluatedQuestionDetail {
  questionId: string;
  questionCode: string;
  questionText: string;
  selectedAnswer: OptionKey | null;
  correctAnswer: OptionKey;
  isCorrect: boolean;
  isSkipped: boolean;
  marksAwarded: number;
  maxMarks: number;
  negativeMarksApplied: number;
  timeSpentSeconds: number;
}

export interface EvaluationOutput {
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  grade: string;
  gradeColor: string;
  gradeDescription: string;
  passed: boolean;
  questionBreakdown: EvaluatedQuestionDetail[];
}

export function computeExamEvaluation(input: EvaluationInput): EvaluationOutput {
  const answerMap = new Map<string, EvaluatableAnswer>();
  for (const ans of input.answers) {
    answerMap.set(ans.questionId, ans);
  }

  let attemptedCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let rawMarksObtained = 0;
  let sumQuestionMarks = 0;

  const questionBreakdown: EvaluatedQuestionDetail[] = [];

  for (const q of input.questions) {
    sumQuestionMarks += q.marks;
    const studentAns = answerMap.get(q.questionId);
    const selectedAnswer = studentAns?.selectedAnswer ?? null;
    const timeSpentSeconds = studentAns?.timeSpentSeconds ?? 0;

    if (!selectedAnswer) {
      unansweredCount += 1;
      questionBreakdown.push({
        questionId: q.questionId,
        questionCode: q.questionCode,
        questionText: q.questionText,
        selectedAnswer: null,
        correctAnswer: q.correctAnswer,
        isCorrect: false,
        isSkipped: true,
        marksAwarded: 0,
        maxMarks: q.marks,
        negativeMarksApplied: 0,
        timeSpentSeconds,
      });
      continue;
    }

    attemptedCount += 1;
    if (selectedAnswer === q.correctAnswer) {
      correctCount += 1;
      rawMarksObtained += q.marks;
      questionBreakdown.push({
        questionId: q.questionId,
        questionCode: q.questionCode,
        questionText: q.questionText,
        selectedAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect: true,
        isSkipped: false,
        marksAwarded: round2(q.marks),
        maxMarks: q.marks,
        negativeMarksApplied: 0,
        timeSpentSeconds,
      });
    } else {
      incorrectCount += 1;
      const penalty = input.negativeMarkingEnabled
        ? q.negativeMarks && q.negativeMarks > 0
          ? q.negativeMarks
          : input.defaultNegativeMarksPerQuestion
        : 0;
      rawMarksObtained -= penalty;
      questionBreakdown.push({
        questionId: q.questionId,
        questionCode: q.questionCode,
        questionText: q.questionText,
        selectedAnswer,
        correctAnswer: q.correctAnswer,
        isCorrect: false,
        isSkipped: false,
        marksAwarded: round2(-penalty),
        maxMarks: q.marks,
        negativeMarksApplied: round2(penalty),
        timeSpentSeconds,
      });
    }
  }

  const effectiveTotalMarks = input.totalExamMarks > 0 ? input.totalExamMarks : sumQuestionMarks;
  const marksObtained = round2(rawMarksObtained);
  const rawPercentage = effectiveTotalMarks > 0 ? (marksObtained / effectiveTotalMarks) * 100 : 0;
  const percentage = round2(Math.max(0, Math.min(100, rawPercentage)));

  const gradeTier = resolveGradeForPercentage(percentage, input.gradingScale);
  const passed = marksObtained >= input.passingMarks;

  return {
    totalQuestions: input.questions.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    totalMarks: round2(effectiveTotalMarks),
    marksObtained,
    percentage,
    grade: gradeTier.name,
    gradeColor: gradeTier.color,
    gradeDescription: gradeTier.description,
    passed,
    questionBreakdown,
  };
}
