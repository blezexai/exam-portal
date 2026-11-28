import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createApp } from '../src/app';
import { User } from '../src/models/User';
import { ExamAttempt } from '../src/models/ExamAttempt';
import { Result } from '../src/models/Result';
import { AuditLog } from '../src/models/AuditLog';
import { hashPassword } from '../src/utils/crypto';

let mongod: MongoMemoryServer;
const app = createApp();

describe('Online Examination Platform End-to-End Integration Tests', () => {
  let adminToken = '';
  let studentAccountToken = '';
  const questionIds: string[] = [];
  let examId = '';
  let regToken = '';
  let attemptId = '';
  let attemptToken = '';
  let resultId = '';
  let resultAccessToken = '';

  beforeAll(async () => {
    const uri = process.env.TEST_MONGODB_URI;
    if (uri) {
      await mongoose.connect(uri);
    } else {
      mongod = await MongoMemoryServer.create();
      await mongoose.connect(mongod.getUri());
    }

    await User.deleteMany({ email: 'admin@test.local' });
    await User.create({
      name: 'Test Admin',
      email: 'admin@test.local',
      phone: '+15550001111',
      passwordHash: await hashPassword('AdminPass123!'),
      role: 'admin',
      status: 'active',
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('authenticates administrator and rejects invalid credentials', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'WrongPassword' });
    expect(bad.status).toBe(401);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'AdminPass123!' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('admin');
    adminToken = res.body.data.token;
  });

  it('creates questions, publishes them, and enforces incomplete exam publishing checks', async () => {
    for (let i = 1; i <= 4; i++) {
      const qRes = await request(app)
        .post('/api/admin/questions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          questionText: `Sample Question ${i}: What is 2 + ${i}?`,
          options: [
            { key: 'A', text: String(2 + i) },
            { key: 'B', text: '99' },
            { key: 'C', text: '100' },
            { key: 'D', text: '101' },
          ],
          correctAnswer: 'A',
          marks: 2.5,
          category: 'Math',
          difficulty: i <= 2 ? 'easy' : 'medium',
          status: i <= 3 ? 'published' : 'draft',
        });
      expect(qRes.status).toBe(201);
      questionIds.push(qRes.body.data._id);
    }

    // Create exam requiring 4 questions while 1 is still draft
    const examRes = await request(app)
      .post('/api/admin/exams')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Integration Math Assessment',
        description: 'Testing dynamic exam flow and evaluation.',
        instructions: 'Answer all 4 questions.',
        category: 'Math',
        durationMinutes: 30,
        totalQuestions: 4,
        totalMarks: 10,
        passingMarks: 5,
        maxAttempts: 1,
        questionSelection: {
          mode: 'manual',
          manualQuestionIds: questionIds,
        },
      });
    expect(examRes.status).toBe(201);
    examId = examRes.body.data._id;

    // Publishing fails because question 4 is draft
    const failPub = await request(app)
      .post(`/api/admin/exams/${examId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(failPub.status).toBe(400);

    // Publish question 4 then publish exam
    const pubQ4 = await request(app)
      .post(`/api/admin/questions/${questionIds[3]}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(pubQ4.status).toBe(200);

    const okPub = await request(app)
      .post(`/api/admin/exams/${examId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okPub.status).toBe(200);
    expect(okPub.body.data.status).toBe('published');
  });

  it('registers student, starts exam without exposing answer keys, and saves answers', async () => {
    const regRes = await request(app)
      .post(`/api/exams/${examId}/register`)
      .send({
        fullName: 'Jane Candidate',
        email: 'jane@candidate.edu',
        phone: '+15559998888',
        acceptedPrivacy: true,
      });
    expect(regRes.status).toBe(201);
    regToken = regRes.body.data.registrationToken;

    const startRes = await request(app)
      .post(`/api/exams/${examId}/start`)
      .send({ registrationToken: regToken, acceptedInstructions: true });
    expect(startRes.status).toBe(201);
    attemptId = startRes.body.data.attemptId;
    attemptToken = startRes.body.data.attemptToken;

    const wsRes = await request(app)
      .get(`/api/attempts/${attemptId}`)
      .set('x-attempt-token', attemptToken);
    expect(wsRes.status).toBe(200);
    expect(wsRes.body.data.questions).toHaveLength(4);
    // Critical security check: correctAnswer must NEVER be sent to student
    for (const q of wsRes.body.data.questions) {
      expect(q.correctAnswer).toBeUndefined();
      expect(q.explanation).toBeUndefined();
    }

    // Save 3 correct answers ('A') and 1 wrong ('B') -> 7.5 / 10 = 75%
    for (let i = 0; i < 4; i++) {
      const q = wsRes.body.data.questions[i];
      const saveRes = await request(app)
        .put(`/api/attempts/${attemptId}/answers`)
        .set('x-attempt-token', attemptToken)
        .send({
          questionId: q.questionId,
          selectedAnswer: i < 3 ? 'A' : 'B',
          markedForReview: i === 3,
        });
      expect(saveRes.status).toBe(200);
    }
  });

  it('submits exam idempotently, evaluates automatically, and enforces result access control', async () => {
    const sub1 = await request(app)
      .post(`/api/attempts/${attemptId}/submit`)
      .set('x-attempt-token', attemptToken)
      .send({ submissionType: 'manual' });
    expect(sub1.status).toBe(200);
    resultId = sub1.body.data.resultId;
    resultAccessToken = sub1.body.data.resultAccessToken;

    // Duplicate submission must NOT create a second Result
    const sub2 = await request(app)
      .post(`/api/attempts/${attemptId}/submit`)
      .set('x-attempt-token', attemptToken)
      .send({ submissionType: 'manual' });
    expect(sub2.status).toBe(200);
    expect(sub2.body.data.alreadySubmitted).toBe(true);
    expect(await Result.countDocuments({ attemptId })).toBe(1);

    // Rejects answer modification after submission
    const lockedSave = await request(app)
      .put(`/api/attempts/${attemptId}/answers`)
      .set('x-attempt-token', attemptToken)
      .send({ questionId: questionIds[0], selectedAnswer: 'D' });
    expect(lockedSave.status).toBe(409);

    // Rejects unauthorized result view without token
    const unauthResult = await request(app).get(`/api/results/${resultId}`);
    expect(unauthResult.status).toBe(403);

    // Allows authorized view with resultAccessToken & hides answer keys
    const authResult = await request(app)
      .get(`/api/results/${resultId}`)
      .set('x-result-token', resultAccessToken);
    expect(authResult.status).toBe(200);
    expect(authResult.body.data.summary.marksObtained).toBe(7.5);
    expect(authResult.body.data.summary.percentage).toBe(75);
    expect(authResult.body.data.summary.grade).toBe('A');
    expect(authResult.body.data.summary.passed).toBe(true);
    expect(authResult.body.data.questionBreakdown).toBeUndefined();

    // Enforces maxAttempts = 1 duplicate attempt prevention
    const dupReg = await request(app)
      .post(`/api/exams/${examId}/register`)
      .send({
        fullName: 'Jane Candidate',
        email: 'jane@candidate.edu',
        phone: '+15559998888',
        acceptedPrivacy: true,
      });
    expect(dupReg.status).toBe(409);
  });

  it('prevents student accounts from accessing admin routes and handles server timer expiry', async () => {
    const stuReg = await request(app).post('/api/auth/register').send({
      name: 'Other Student',
      email: 'other@student.edu',
      phone: '+15557776666',
      password: 'StudentPass123!',
    });
    expect(stuReg.status).toBe(201);
    studentAccountToken = stuReg.body.data.token;

    // Student cannot access admin routes
    const adminBlock = await request(app)
      .get('/api/admin/analytics/dashboard')
      .set('Authorization', `Bearer ${studentAccountToken}`);
    expect(adminBlock.status).toBe(403);

    // Student cannot view Jane's result
    const crossStudentBlock = await request(app)
      .get(`/api/results/${resultId}`)
      .set('Authorization', `Bearer ${studentAccountToken}`);
    expect(crossStudentBlock.status).toBe(403);

    // Start exam as Other Student and simulate expired serverDeadline
    const startOther = await request(app)
      .post(`/api/exams/${examId}/start`)
      .set('Authorization', `Bearer ${studentAccountToken}`)
      .send({ acceptedInstructions: true });
    expect(startOther.status).toBe(201);
    const otherAttemptId = startOther.body.data.attemptId;

    await ExamAttempt.updateOne(
      { _id: otherAttemptId },
      { $set: { serverDeadline: new Date(Date.now() - 10000) } }
    );

    const lateSave = await request(app)
      .put(`/api/attempts/${otherAttemptId}/answers`)
      .set('Authorization', `Bearer ${studentAccountToken}`)
      .send({ questionId: questionIds[0], selectedAnswer: 'A' });
    expect(lateSave.status).toBe(409);
    expect(lateSave.body.code).toBe('EXAM_EXPIRED');
  });

  it('allows admin manual score modification with audit trail and returns accurate analytics', async () => {
    const adj = await request(app)
      .put(`/api/admin/results/${resultId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newMarks: 9.5, reason: 'Grace marks awarded after question review' });
    expect(adj.status).toBe(200);
    expect(adj.body.data.marksObtained).toBe(9.5);
    expect(adj.body.data.percentage).toBe(95);
    expect(adj.body.data.grade).toBe('A+');

    const auditExists = await AuditLog.exists({
      action: 'RESULT_MANUALLY_ADJUSTED',
      entityId: resultId,
    });
    expect(auditExists).toBeTruthy();

    const dash = await request(app)
      .get('/api/admin/analytics/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.kpis.completedAttempts).toBe(2);
    expect(dash.body.data.kpis.publishedExams).toBe(1);
  });
});
