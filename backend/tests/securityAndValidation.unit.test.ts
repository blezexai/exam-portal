import { describe, it, expect } from 'vitest';
import {
  loginSchema,
  studentAccountRegisterSchema,
} from '../src/validators/authValidators';
import {
  examRegistrationSchema,
  saveAnswerSchema,
  startExamSchema,
} from '../src/validators/attemptValidators';
import { createQuestionSchema } from '../src/validators/questionValidators';
import { adjustResultSchema, updateSettingsSchema } from '../src/validators/adminValidators';
import { isExamCurrentlyAvailable } from '../src/services/examService';
import {
  generateCode,
  generateOpaqueToken,
  hashPassword,
  normalizeQuestionTextHash,
  sha256,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
} from '../src/utils/crypto';

describe('Security, Auth, Validation & Exam Availability Unit Tests', () => {
  it('hashes and verifies passwords with bcrypt and signs/verifies JWTs', async () => {
    const hash = await hashPassword('StrongPass!2026');
    expect(hash).not.toBe('StrongPass!2026');
    expect(await verifyPassword('StrongPass!2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);

    const jwtToken = signAuthToken({
      sub: 'user-123',
      email: 'admin@example.com',
      role: 'admin',
      name: 'Admin',
    });
    const decoded = verifyAuthToken(jwtToken);
    expect(decoded.sub).toBe('user-123');
    expect(decoded.role).toBe('admin');
  });

  it('generates opaque tokens and consistent normalized question hashes', () => {
    const t1 = generateOpaqueToken(16);
    const t2 = generateOpaqueToken(16);
    expect(t1).not.toBe(t2);
    expect(sha256(t1)).toHaveLength(64);
    expect(generateCode('RES')).toMatch(/^RES-\d{4}-[A-F0-9]{8}$/);

    const h1 = normalizeQuestionTextHash('  What is   HTTP 201? ');
    const h2 = normalizeQuestionTextHash('what is http 201?');
    expect(h1).toBe(h2);
  });

  it('enforces exam status and start/end date availability windows', () => {
    const now = new Date('2026-11-28T12:00:00Z');
    expect(
      isExamCurrentlyAvailable({ status: 'draft' }, now)
    ).toBe(false);
    expect(
      isExamCurrentlyAvailable({ status: 'closed' }, now)
    ).toBe(false);
    expect(
      isExamCurrentlyAvailable({ status: 'archived' }, now)
    ).toBe(false);
    expect(
      isExamCurrentlyAvailable(
        { status: 'published', startDate: new Date('2026-11-29T00:00:00Z') },
        now
      )
    ).toBe(false);
    expect(
      isExamCurrentlyAvailable(
        { status: 'published', endDate: new Date('2026-11-27T00:00:00Z') },
        now
      )
    ).toBe(false);
    expect(
      isExamCurrentlyAvailable(
        {
          status: 'published',
          startDate: new Date('2026-11-28T00:00:00Z'),
          endDate: new Date('2026-11-29T00:00:00Z'),
        },
        now
      )
    ).toBe(true);
  });

  it('validates registration, instructions acceptance, questions, answers, and score adjustments', () => {
    expect(
      loginSchema.safeParse({ email: 'bad-email', password: '123' }).success
    ).toBe(false);
    expect(
      studentAccountRegisterSchema.safeParse({
        name: 'Alice',
        email: 'alice@uni.edu',
        phone: '+1 555 222 3333',
        password: 'Password123',
      }).success
    ).toBe(true);

    expect(
      examRegistrationSchema.safeParse({
        fullName: 'Bob',
        email: 'bob@uni.edu',
        phone: 'invalid',
        acceptedPrivacy: true,
      }).success
    ).toBe(false);

    expect(startExamSchema.safeParse({ acceptedInstructions: false }).success).toBe(false);
    expect(startExamSchema.safeParse({ acceptedInstructions: true }).success).toBe(true);

    expect(
      createQuestionSchema.safeParse({
        questionText: 'Valid question text?',
        options: [
          { key: 'A', text: 'One' },
          { key: 'B', text: 'Two' },
          { key: 'C', text: 'Three' },
          { key: 'D', text: 'Four' },
        ],
        correctAnswer: 'B',
        marks: 1,
        category: 'General',
        difficulty: 'easy',
      }).success
    ).toBe(true);

    expect(
      saveAnswerSchema.safeParse({ questionId: 'q1', selectedAnswer: 'E' }).success
    ).toBe(false);

    expect(
      adjustResultSchema.safeParse({ newMarks: 10, reason: 'No' }).success
    ).toBe(false);

    expect(
      updateSettingsSchema.safeParse({
        gradingScale: [
          {
            name: 'Pass',
            minPercentage: 0,
            maxPercentage: 100,
            description: 'Pass',
            color: '#059669',
            isPassing: true,
          },
        ],
      }).success
    ).toBe(true);
  });
});
