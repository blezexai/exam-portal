import mongoose, { Document, Schema } from 'mongoose';
import { OptionKey, QuestionDifficulty, QuestionStatus, QuestionType } from '../types';

export interface IQuestionOption {
  key: OptionKey;
  text: string;
}

export interface IQuestion extends Document {
  questionCode: string;
  questionText: string;
  questionType: QuestionType;
  options: IQuestionOption[];
  correctAnswer: OptionKey;
  marks: number;
  negativeMarks: number;
  category: string;
  difficulty: QuestionDifficulty;
  explanation?: string;
  imageUrl?: string;
  tags: string[];
  status: QuestionStatus;
  textHash: string;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const QuestionOptionSchema = new Schema<IQuestionOption>(
  {
    key: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
    text: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const QuestionSchema = new Schema<IQuestion>(
  {
    questionCode: { type: String, required: true, unique: true, trim: true },
    questionText: { type: String, required: true, trim: true },
    questionType: { type: String, enum: ['mcq_single'], default: 'mcq_single' },
    options: {
      type: [QuestionOptionSchema],
      required: true,
      validate: {
        validator: (opts: IQuestionOption[]) => Array.isArray(opts) && opts.length === 4,
        message: 'A multiple-choice question must have exactly 4 options (A, B, C, D).',
      },
    },
    correctAnswer: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
    marks: { type: Number, required: true, min: 0.25, default: 1 },
    negativeMarks: { type: Number, min: 0, default: 0 },
    category: { type: String, required: true, trim: true, index: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium', index: true },
    explanation: { type: String, trim: true, default: '' },
    imageUrl: { type: String, trim: true, default: '' },
    tags: { type: [String], default: [], index: true },
    status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
    textHash: { type: String, required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

QuestionSchema.index({ status: 1, category: 1, difficulty: 1 });
QuestionSchema.index({ questionText: 'text', category: 'text', tags: 'text' });

export const Question = mongoose.model<IQuestion>('Question', QuestionSchema);
