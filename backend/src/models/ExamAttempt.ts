import mongoose, { Document, Schema } from 'mongoose';
import { AttemptStatus, OptionKey, SubmissionType } from '../types';

export interface IAssignedQuestion {
  questionId: mongoose.Types.ObjectId;
  order: number;
  optionOrder: OptionKey[];
}

export interface IExamAttempt extends Document {
  studentId: mongoose.Types.ObjectId;
  examId: mongoose.Types.ObjectId;
  attemptNumber: number;
  attemptTokenHash: string;
  assignedQuestions: IAssignedQuestion[];
  startedAt: Date;
  serverDeadline: Date;
  submittedAt?: Date;
  status: AttemptStatus;
  submissionType?: SubmissionType;
  registrationSnapshot: {
    fullName: string;
    email: string;
    phone: string;
    studentIdCode?: string;
    institution?: string;
    customFields?: Record<string, string>;
  };
  metadata: {
    ipAddress?: string;
    userAgent?: string;
  };
  lastActiveAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AssignedQuestionSchema = new Schema<IAssignedQuestion>(
  {
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    order: { type: Number, required: true },
    optionOrder: { type: [String], enum: ['A', 'B', 'C', 'D'], default: ['A', 'B', 'C', 'D'] },
  },
  { _id: false }
);

const ExamAttemptSchema = new Schema<IExamAttempt>(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    examId: { type: Schema.Types.ObjectId, ref: 'Exam', required: true, index: true },
    attemptNumber: { type: Number, required: true, min: 1 },
    attemptTokenHash: { type: String, required: true, index: true },
    assignedQuestions: { type: [AssignedQuestionSchema], default: [] },
    startedAt: { type: Date, required: true },
    serverDeadline: { type: Date, required: true, index: true },
    submittedAt: { type: Date },
    status: {
      type: String,
      enum: ['in_progress', 'submitting', 'submitted', 'expired'],
      default: 'in_progress',
      index: true,
    },
    submissionType: { type: String, enum: ['manual', 'auto_timeout', 'admin_closed'] },
    registrationSnapshot: {
      fullName: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
      studentIdCode: { type: String },
      institution: { type: String },
      customFields: { type: Schema.Types.Mixed },
    },
    metadata: {
      ipAddress: { type: String },
      userAgent: { type: String },
    },
    lastActiveAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

ExamAttemptSchema.index({ examId: 1, studentId: 1, attemptNumber: 1 }, { unique: true });
ExamAttemptSchema.index({ status: 1, serverDeadline: 1 });

export const ExamAttempt = mongoose.model<IExamAttempt>('ExamAttempt', ExamAttemptSchema);
