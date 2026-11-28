import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

export const studentAccountRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s\-()]{7,20}$/, 'Please enter a valid mobile number.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(100),
  studentIdCode: z.string().trim().max(60).optional(),
  institution: z.string().trim().max(160).optional(),
});
