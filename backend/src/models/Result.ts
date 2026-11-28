import mongoose, { Document, Schema } from 'mongoose';
import { OptionKey } from '../types';

export interface IQuestionResultBreakdown {
  questionId: mongoose.Types.ObjectId;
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

export interface IResult extends Document {
  resultCode: string;
  accessTokenHash: string;
  attemptId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  examId: mongoose.Types.ObjectId;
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
  timeTakenSeconds: number;
  questionBreakdown: IQuestionResultBreakdown[];
  manualAdjustment?: {
    isAdjusted: boolean;
    previousMarks: number;
    newMarks: number;
    reason: string;
    adjustedBy: mongoose.Types.ObjectId;
    adjustedAt: Date;
  };
  submittedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionBreakdownSchema = new Schema<IQuestionResultBreakdown>(
  {
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    questionCode: { type: String, required: true },
    questionText: { type: String, required: true },
    selectedAnswer: { type: String, enum: ['A', 'B', 'C', 'D', null], default: null },
    correctAnswer: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
    isCorrect: { type: Boolean, required: true },
    isSkipped: { type: Boolean, required: true },
    marksAwarded: { type: Number, required: true },
    maxMarks: { type: Number, required: true },
    negativeMarksApplied: { type: Number, default: 0 },
    timeSpentSeconds: { type: Number, default: 0 },
  },
  { _id: false }
);

const ResultSchema = new Schema<IResult>(
  {
    resultCode: { type: String, required: true, unique: true, index: true },
    accessTokenHash: { type: String, required: true },
    attemptId: { type: Schema.Types.ObjectId, ref: 'ExamAttempt', required: true, unique: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    examId: { type: Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
    totalQuestions: { type: Number, required: true },
    attemptedCount: { type: Number, required: true },
    correctCount: { type: Number, required: true },
    incorrectCount: { type: Number, required: true },
    unansweredCount: { type: Number, required: true },
    totalMarks: { type: Number, required: true },
    marksObtained: { type: Number, required: true },
    percentage: { type: Number, required: true },
    grade: { type: String, required: true, index: true },
    gradeColor: { type: String, default: '#2563eb' },
    gradeDescription: { type: String, default: '' },
    passed: { type: Boolean, required: true, index: true },
    timeTakenSeconds: { type: Number, required: true, min: 0 },
    questionBreakdown: { type: [QuestionBreakdownSchema], default: [] },
    manualAdjustment: {
      isAdjusted: { type: Boolean, default: false },
      previousMarks: { type: Number },
      newMarks: { type: Number },
      reason: { type: String },
      adjustedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      adjustedAt: { type: Date },
    },
    submittedAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

ResultSchema.index({ examId: 1, submittedAt: -1 });
ResultSchema.index({ studentId: 1, submittedAt: -1 });
ResultSchema.index({ 'questionBreakdown.questionId': 1 });

export const Result = mongoose.model<IResult>('Result', ResultSchema);
