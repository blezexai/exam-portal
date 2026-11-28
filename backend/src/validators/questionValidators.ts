import { z } from 'zod';

const optionSchema = z.object({
  key: z.enum(['A', 'B', 'C', 'D']),
  text: z.string().trim().min(1, 'Option text cannot be empty.'),
});

export const createQuestionSchema = z
  .object({
    questionText: z.string().trim().min(3, 'Question text is required.').max(4000),
    questionType: z.enum(['mcq_single']).default('mcq_single'),
    options: z.array(optionSchema).length(4, 'Exactly 4 options (A, B, C, D) are required.'),
    correctAnswer: z.enum(['A', 'B', 'C', 'D']),
    marks: z.coerce.number().min(0.25, 'Marks must be at least 0.25.').max(100).default(1),
    negativeMarks: z.coerce.number().min(0).max(100).default(0),
    category: z.string().trim().min(1, 'Category/topic is required.').max(100),
    difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
    explanation: z.string().trim().max(4000).optional().default(''),
    imageUrl: z
      .string()
      .trim()
      .refine((v) => !v || v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'), {
        message: 'Image URL must be a valid relative path or http(s) URL.',
      })
      .optional()
      .default(''),
    tags: z.array(z.string().trim().min(1)).optional().default([]),
    status: z.enum(['draft', 'published', 'archived']).optional().default('draft'),
  })
  .refine(
    (data) => {
      const keys = new Set(data.options.map((o) => o.key));
      return keys.size === 4 && keys.has(data.correctAnswer);
    },
    { message: 'Options must have unique keys A, B, C, D and correct answer must match one of them.' }
  );

export const updateQuestionSchema = z
  .object({
    questionText: z.string().trim().min(3).max(4000).optional(),
    options: z.array(optionSchema).length(4).optional(),
    correctAnswer: z.enum(['A', 'B', 'C', 'D']).optional(),
    marks: z.coerce.number().min(0.25).max(100).optional(),
    negativeMarks: z.coerce.number().min(0).max(100).optional(),
    category: z.string().trim().min(1).max(100).optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    explanation: z.string().trim().max(4000).optional(),
    imageUrl: z.string().trim().optional(),
    tags: z.array(z.string().trim().min(1)).optional(),
    status: z.enum(['draft', 'published', 'archived']).optional(),
  })
  .refine(
    (data) => {
      if (data.options) {
        const keys = new Set(data.options.map((o) => o.key));
        if (keys.size !== 4) return false;
      }
      return true;
    },
    { message: 'Options must contain keys A, B, C, and D without duplicates.' }
  );

export const bulkQuestionActionSchema = z.object({
  questionIds: z.array(z.string().min(1)).min(1, 'Select at least one question.'),
  action: z.enum(['publish', 'unpublish', 'archive']),
});
