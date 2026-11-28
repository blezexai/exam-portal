import { z } from 'zod';

const customFieldSchema = z.object({
  name: z.string().trim().min(1),
  label: z.string().trim().min(1),
  type: z.enum(['text', 'number', 'select']).default('text'),
  required: z.boolean().default(false),
  options: z.array(z.string()).optional(),
});

export const createExamSchema = z.object({
  title: z.string().trim().min(3, 'Exam title is required.').max(180),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens.')
    .optional(),
  description: z.string().trim().min(5, 'Exam description is required.'),
  instructions: z.string().trim().min(5, 'Exam instructions are required.'),
  eligibility: z.string().trim().optional().default(''),
  category: z.string().trim().min(1, 'Category is required.').max(100),
  durationMinutes: z.coerce.number().int().min(1).max(600),
  totalQuestions: z.coerce.number().int().min(1).max(500),
  totalMarks: z.coerce.number().min(1).max(10000),
  passingMarks: z.coerce.number().min(0),
  startDate: z.string().datetime().optional().nullable(),
  endDate: z.string().datetime().optional().nullable(),
  maxAttempts: z.coerce.number().int().min(1).max(50).default(1),
  registrationConfig: z
    .object({
      requireStudentId: z.boolean().default(false),
      requireInstitution: z.boolean().default(false),
      requireLogin: z.boolean().default(false),
      customFields: z.array(customFieldSchema).default([]),
    })
    .optional(),
  settings: z
    .object({
      negativeMarkingEnabled: z.boolean().default(false),
      negativeMarksPerQuestion: z.coerce.number().min(0).default(0),
      shuffleQuestions: z.boolean().default(true),
      shuffleOptions: z.boolean().default(false),
      allowReview: z.boolean().default(true),
      allowBackNavigation: z.boolean().default(true),
      autoSubmitOnExpiry: z.boolean().default(true),
      resultVisibility: z.enum(['immediate', 'delayed']).default('immediate'),
      allowAnswerReview: z.boolean().default(false),
      showScoreAndGrade: z.boolean().default(true),
    })
    .optional(),
  questionSelection: z
    .object({
      mode: z.enum(['manual', 'random']).default('manual'),
      manualQuestionIds: z.array(z.string()).default([]),
      randomRules: z
        .object({
          categories: z.array(z.string()).default([]),
          easyCount: z.coerce.number().int().min(0).default(0),
          mediumCount: z.coerce.number().int().min(0).default(0),
          hardCount: z.coerce.number().int().min(0).default(0),
        })
        .default({ categories: [], easyCount: 0, mediumCount: 0, hardCount: 0 }),
    })
    .optional(),
  status: z.enum(['draft', 'scheduled', 'published', 'active', 'closed', 'archived']).optional(),
});

export const updateExamSchema = createExamSchema.partial();

export const scheduleExamSchema = z.object({
  startDate: z.string().datetime(),
  endDate: z.string().datetime().optional().nullable(),
});
