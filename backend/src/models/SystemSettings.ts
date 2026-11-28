import mongoose, { Document, Schema } from 'mongoose';
import { GradeThreshold, ResultVisibility } from '../types';

export interface ISystemSettings extends Document {
  key: string;
  gradingScale: GradeThreshold[];
  examDefaults: {
    durationMinutes: number;
    passingPercentage: number;
    maxAttempts: number;
    negativeMarkingEnabled: boolean;
    negativeMarksPerQuestion: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowReview: boolean;
    allowBackNavigation: boolean;
    autoSubmitOnExpiry: boolean;
    resultVisibility: ResultVisibility;
    showScoreAndGrade: boolean;
    allowAnswerReview: boolean;
  };
  security: {
    requireStudentLogin: boolean;
    allowPublicRegistration: boolean;
    enforceSingleActiveAttempt: boolean;
  };
  resultFeatures: {
    allowPdfDownload: boolean;
    allowEmailResult: boolean;
    allowVerificationShare: boolean;
  };
  emailConfig: {
    enabled: boolean;
    fromName: string;
    fromEmail: string;
  };
  updatedAt: Date;
}

export const DEFAULT_GRADING_SCALE: GradeThreshold[] = [
  {
    name: 'A+',
    minPercentage: 90,
    maxPercentage: 100,
    description: 'Outstanding Performance',
    color: '#059669',
    isPassing: true,
  },
  {
    name: 'A',
    minPercentage: 75,
    maxPercentage: 89.99,
    description: 'Excellent Performance',
    color: '#10b981',
    isPassing: true,
  },
  {
    name: 'B+',
    minPercentage: 50,
    maxPercentage: 74.99,
    description: 'Good Performance',
    color: '#2563eb',
    isPassing: true,
  },
  {
    name: 'B',
    minPercentage: 37.5,
    maxPercentage: 49.99,
    description: 'Satisfactory Performance',
    color: '#d97706',
    isPassing: true,
  },
  {
    name: 'Needs Improvement',
    minPercentage: 0,
    maxPercentage: 37.49,
    description: 'Needs Improvement',
    color: '#dc2626',
    isPassing: false,
  },
];

const GradeThresholdSchema = new Schema<GradeThreshold>(
  {
    name: { type: String, required: true, trim: true },
    minPercentage: { type: Number, required: true, min: 0, max: 100 },
    maxPercentage: { type: Number, required: true, min: 0, max: 100 },
    description: { type: String, default: '', trim: true },
    color: { type: String, default: '#2563eb', trim: true },
    isPassing: { type: Boolean, required: true },
  },
  { _id: false }
);

const SystemSettingsSchema = new Schema<ISystemSettings>(
  {
    key: { type: String, default: 'global', unique: true },
    gradingScale: { type: [GradeThresholdSchema], default: () => DEFAULT_GRADING_SCALE },
    examDefaults: {
      durationMinutes: { type: Number, default: 60 },
      passingPercentage: { type: Number, default: 37.5 },
      maxAttempts: { type: Number, default: 1 },
      negativeMarkingEnabled: { type: Boolean, default: false },
      negativeMarksPerQuestion: { type: Number, default: 0.25 },
      shuffleQuestions: { type: Boolean, default: true },
      shuffleOptions: { type: Boolean, default: false },
      allowReview: { type: Boolean, default: true },
      allowBackNavigation: { type: Boolean, default: true },
      autoSubmitOnExpiry: { type: Boolean, default: true },
      resultVisibility: { type: String, enum: ['immediate', 'delayed'], default: 'immediate' },
      showScoreAndGrade: { type: Boolean, default: true },
      allowAnswerReview: { type: Boolean, default: false },
    },
    security: {
      requireStudentLogin: { type: Boolean, default: false },
      allowPublicRegistration: { type: Boolean, default: true },
      enforceSingleActiveAttempt: { type: Boolean, default: true },
    },
    resultFeatures: {
      allowPdfDownload: { type: Boolean, default: true },
      allowEmailResult: { type: Boolean, default: false },
      allowVerificationShare: { type: Boolean, default: true },
    },
    emailConfig: {
      enabled: { type: Boolean, default: false },
      fromName: { type: String, default: 'Assessment Portal' },
      fromEmail: { type: String, default: 'no-reply@example.com' },
    },
  },
  { timestamps: true }
);

export const SystemSettings = mongoose.model<ISystemSettings>('SystemSettings', SystemSettingsSchema);
