import { z } from 'zod';

export const updateStudentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s\-()]{7,20}$/, 'Please provide a valid mobile number.')
    .optional(),
  studentIdCode: z.string().trim().max(60).optional(),
  institution: z.string().trim().max(160).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
});

export const adjustResultSchema = z.object({
  newMarks: z.coerce.number().min(0, 'Marks cannot be negative.'),
  reason: z.string().trim().min(5, 'A clear reason (at least 5 characters) is required for score adjustment.').max(500),
});

const gradeThresholdSchema = z.object({
  name: z.string().trim().min(1).max(60),
  minPercentage: z.coerce.number().min(0).max(100),
  maxPercentage: z.coerce.number().min(0).max(100),
  description: z.string().trim().max(200).optional().default(''),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code.').default('#2563eb'),
  isPassing: z.boolean(),
});

export const updateSettingsSchema = z.object({
  gradingScale: z.array(gradeThresholdSchema).min(1).optional(),
  examDefaults: z
    .object({
      durationMinutes: z.coerce.number().int().min(1).max(600),
      passingPercentage: z.coerce.number().min(0).max(100),
      maxAttempts: z.coerce.number().int().min(1).max(50),
      negativeMarkingEnabled: z.boolean(),
      negativeMarksPerQuestion: z.coerce.number().min(0),
      shuffleQuestions: z.boolean(),
      shuffleOptions: z.boolean(),
      allowReview: z.boolean(),
      allowBackNavigation: z.boolean(),
      autoSubmitOnExpiry: z.boolean(),
      resultVisibility: z.enum(['immediate', 'delayed']),
      showScoreAndGrade: z.boolean(),
      allowAnswerReview: z.boolean(),
    })
    .partial()
    .optional(),
  security: z
    .object({
      requireStudentLogin: z.boolean(),
      allowPublicRegistration: z.boolean(),
      enforceSingleActiveAttempt: z.boolean(),
    })
    .partial()
    .optional(),
  resultFeatures: z
    .object({
      allowPdfDownload: z.boolean(),
      allowEmailResult: z.boolean(),
      allowVerificationShare: z.boolean(),
    })
    .partial()
    .optional(),
  emailConfig: z
    .object({
      enabled: z.boolean(),
      fromName: z.string().trim().min(1),
      fromEmail: z.string().trim().email(),
    })
    .partial()
    .optional(),
});
