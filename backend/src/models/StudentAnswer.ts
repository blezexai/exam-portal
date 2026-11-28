import mongoose, { Document, Schema } from 'mongoose';
import { AnswerPaletteStatus, OptionKey } from '../types';

export interface IStudentAnswer extends Document {
  attemptId: mongoose.Types.ObjectId;
  questionId: mongoose.Types.ObjectId;
  selectedAnswer: OptionKey | null;
  status: AnswerPaletteStatus;
  markedForReview: boolean;
  timeSpentSeconds: number;
  savedAt: Date;
}

const StudentAnswerSchema = new Schema<IStudentAnswer>(
  {
    attemptId: { type: Schema.Types.ObjectId, ref: 'ExamAttempt', required: true, index: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
    selectedAnswer: { type: String, enum: ['A', 'B', 'C', 'D', null], default: null },
    status: {
      type: String,
      enum: ['not_visited', 'visited_unanswered', 'answered', 'marked_for_review', 'answered_and_marked'],
      default: 'not_visited',
    },
    markedForReview: { type: Boolean, default: false },
    timeSpentSeconds: { type: Number, default: 0, min: 0 },
    savedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

StudentAnswerSchema.index({ attemptId: 1, questionId: 1 }, { unique: true });

export const StudentAnswer = mongoose.model<IStudentAnswer>('StudentAnswer', StudentAnswerSchema);
