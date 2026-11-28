import { z } from 'zod';

export const examRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required (minimum 2 characters).').max(120),
  email: z.string().trim().email('Please provide a valid email address.').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s\-()]{7,20}$/, 'Please provide a valid mobile number (7-20 digits).'),
  studentIdCode: z.string().trim().max(60).optional().default(''),
  institution: z.string().trim().max(160).optional().default(''),
  customFields: z.record(z.string()).optional().default({}),
  acceptedPrivacy: z
    .boolean()
    .refine((v) => v === true, 'You must accept the privacy notice to register.'),
});

export const startExamSchema = z.object({
  registrationToken: z.string().min(1).optional(),
  email: z.string().trim().email().toLowerCase().optional(),
  acceptedInstructions: z
    .boolean()
    .refine((v) => v === true, 'You must confirm that you have read and understood the instructions.'),
});

export const saveAnswerSchema = z.object({
  questionId: z.string().min(1, 'Question ID is required.'),
  selectedAnswer: z.enum(['A', 'B', 'C', 'D']).nullable().optional(),
  markedForReview: z.boolean().optional(),
  visited: z.boolean().optional(),
  timeSpentDeltaSeconds: z.coerce.number().min(0).max(600).optional().default(0),
});

export const submitAttemptSchema = z.object({
  submissionType: z.enum(['manual', 'auto_timeout']).optional().default('manual'),
});
