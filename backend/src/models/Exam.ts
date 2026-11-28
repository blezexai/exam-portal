import mongoose, { Document, Schema } from 'mongoose';
import { ExamStatus, GradeThreshold, QuestionSelectionMode, ResultVisibility } from '../types';

export interface ICustomRegistrationField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select';
  required: boolean;
  options?: string[];
}

export interface IExam extends Document {
  title: string;
  slug: string;
  description: string;
  instructions: string;
  eligibility?: string;
  category: string;
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  passingMarks: number;
  startDate?: Date;
  endDate?: Date;
  maxAttempts: number;
  registrationConfig: {
    requireStudentId: boolean;
    requireInstitution: boolean;
    requireLogin: boolean;
    customFields: ICustomRegistrationField[];
  };
  settings: {
    negativeMarkingEnabled: boolean;
    negativeMarksPerQuestion: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowReview: boolean;
    allowBackNavigation: boolean;
    autoSubmitOnExpiry: boolean;
    resultVisibility: ResultVisibility;
    allowAnswerReview: boolean;
    showScoreAndGrade: boolean;
  };
  questionSelection: {
    mode: QuestionSelectionMode;
    manualQuestionIds: mongoose.Types.ObjectId[];
    randomRules: {
      categories: string[];
      easyCount: number;
      mediumCount: number;
      hardCount: number;
    };
  };
  gradingScaleOverride?: GradeThreshold[];
  status: ExamStatus;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CustomFieldSchema = new Schema<ICustomRegistrationField>(
  {
    name: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    type: { type: String, enum: ['text', 'number', 'select'], default: 'text' },
    required: { type: Boolean, default: false },
    options: { type: [String], default: [] },
  },
  { _id: false }
);

const ExamSchema = new Schema<IExam>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true },
    instructions: { type: String, required: true, trim: true },
    eligibility: { type: String, trim: true, default: '' },
    category: { type: String, required: true, trim: true, index: true },
    durationMinutes: { type: Number, required: true, min: 1, max: 600 },
    totalQuestions: { type: Number, required: true, min: 1 },
    totalMarks: { type: Number, required: true, min: 1 },
    passingMarks: { type: Number, required: true, min: 0 },
    startDate: { type: Date, index: true },
    endDate: { type: Date, index: true },
    maxAttempts: { type: Number, default: 1, min: 1 },
    registrationConfig: {
      requireStudentId: { type: Boolean, default: false },
      requireInstitution: { type: Boolean, default: false },
      requireLogin: { type: Boolean, default: false },
      customFields: { type: [CustomFieldSchema], default: [] },
    },
    settings: {
      negativeMarkingEnabled: { type: Boolean, default: false },
      negativeMarksPerQuestion: { type: Number, default: 0, min: 0 },
      shuffleQuestions: { type: Boolean, default: true },
      shuffleOptions: { type: Boolean, default: false },
      allowReview: { type: Boolean, default: true },
      allowBackNavigation: { type: Boolean, default: true },
      autoSubmitOnExpiry: { type: Boolean, default: true },
      resultVisibility: { type: String, enum: ['immediate', 'delayed'], default: 'immediate' },
      allowAnswerReview: { type: Boolean, default: false },
      showScoreAndGrade: { type: Boolean, default: true },
    },
    questionSelection: {
      mode: { type: String, enum: ['manual', 'random'], default: 'manual' },
      manualQuestionIds: [{ type: Schema.Types.ObjectId, ref: 'Question' }],
      randomRules: {
        categories: { type: [String], default: [] },
        easyCount: { type: Number, default: 0, min: 0 },
        mediumCount: { type: Number, default: 0, min: 0 },
        hardCount: { type: Number, default: 0, min: 0 },
      },
    },
    gradingScaleOverride: { type: [Schema.Types.Mixed], default: undefined },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'published', 'active', 'closed', 'archived'],
      default: 'draft',
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

ExamSchema.index({ status: 1, startDate: 1, endDate: 1 });

export const Exam = mongoose.model<IExam>('Exam', ExamSchema);
