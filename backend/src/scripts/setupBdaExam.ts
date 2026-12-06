import fs from 'fs';
import path from 'path';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { User } from '../models/User';
import { Question } from '../models/Question';
import { Exam } from '../models/Exam';
import { ExamAttempt } from '../models/ExamAttempt';
import { StudentAnswer } from '../models/StudentAnswer';
import { Result } from '../models/Result';
import { SystemSettings, DEFAULT_GRADING_SCALE } from '../models/SystemSettings';
import { hashPassword, normalizeQuestionTextHash } from '../utils/crypto';
import { OptionKey, QuestionDifficulty } from '../types';

interface ParsedBdaQuestion {
  number: number;
  questionText: string;
  options: Array<{ key: OptionKey; text: string }>;
  correctAnswer: OptionKey;
  explanation: string;
  category: string;
  difficulty: QuestionDifficulty;
}

function parseBdaMarkdown(markdown: string): ParsedBdaQuestion[] {
  const lines = markdown.split(/\r?\n/);
  let currentCategory = 'General';
  const questions: ParsedBdaQuestion[] = [];
  let current: Partial<ParsedBdaQuestion> & { options?: Array<{ key: OptionKey; text: string }> } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const sectionMatch = line.match(/^##\s+Section\s+\d+:\s*(.+)$/i);
    if (sectionMatch) {
      currentCategory = sectionMatch[1].trim();
      continue;
    }

    const qMatch = line.match(/^\*\*(\d+)\.\s+(.+)\*\*$/);
    if (qMatch) {
      if (current && current.questionText && current.options?.length === 4 && current.correctAnswer) {
        questions.push(current as ParsedBdaQuestion);
      }
      const qNum = Number(qMatch[1]);
      current = {
        number: qNum,
        questionText: qMatch[2].trim(),
        options: [],
        category: currentCategory,
        difficulty: qNum >= 29 ? 'hard' : qNum >= 15 ? 'medium' : 'easy',
      };
      continue;
    }

    const optMatch = line.match(/^-\s+([A-D])\)\s+(.+)$/);
    if (optMatch && current) {
      current.options = current.options || [];
      current.options.push({
        key: optMatch[1] as OptionKey,
        text: optMatch[2].trim(),
      });
      continue;
    }

    const ansMatch = line.match(/^-\s+\*\*Answer:\*\*\s*([A-D])\s*[—-]\s*(.+)$/);
    if (ansMatch && current) {
      current.correctAnswer = ansMatch[1] as OptionKey;
      current.explanation = ansMatch[2].trim();
      continue;
    }
  }

  if (current && current.questionText && current.options?.length === 4 && current.correctAnswer) {
    questions.push(current as ParsedBdaQuestion);
  }

  return questions;
}

async function run() {
  const filePath =
    process.argv[2] ||
    path.resolve('C:\\Users\\hari1\\Downloads\\bda_senior_bda_situational_judgement_test_35_questions.md');

  if (!fs.existsSync(filePath)) {
    throw new Error(`Questions file not found at: ${filePath}`);
  }

  const markdown = fs.readFileSync(filePath, 'utf8');
  const parsed = parseBdaMarkdown(markdown);

  if (parsed.length !== 35) {
    throw new Error(`Expected 35 questions from markdown, parsed ${parsed.length}. Aborting.`);
  }

  for (const q of parsed) {
    const keys = q.options.map((o) => o.key).join(',');
    if (keys !== 'A,B,C,D' || !['A', 'B', 'C', 'D'].includes(q.correctAnswer)) {
      throw new Error(`Question ${q.number} failed option/answer validation.`);
    }
  }

  await connectDatabase();
  console.log('[SetupBDA] Connected to MongoDB.');

  // Ensure an admin user exists (preserve existing admin if present)
  let admin = await User.findOne({ role: 'admin' });
  if (!admin) {
    const fallbackPass = process.env.DEV_ADMIN_PASSWORD || 'Admin@12345';
    admin = await User.create({
      name: 'Platform Administrator',
      email: 'admin@assesspro.local',
      phone: '+15550000001',
      passwordHash: await hashPassword(fallbackPass),
      role: 'admin',
      status: 'active',
    });
    console.log(`[SetupBDA] Created admin user: ${admin.email}`);
  }

  // Ensure global grading settings exist
  const existingSettings = await SystemSettings.findOne({ key: 'global' });
  if (!existingSettings) {
    await SystemSettings.create({ key: 'global', gradingScale: DEFAULT_GRADING_SCALE });
  }

  // Remove all previous exams, questions, attempts, answers, and results
  const [delExams, delQuestions, delAttempts, delAnswers, delResults] = await Promise.all([
    Exam.deleteMany({}),
    Question.deleteMany({}),
    ExamAttempt.deleteMany({}),
    StudentAnswer.deleteMany({}),
    Result.deleteMany({}),
  ]);

  console.log(
    `[SetupBDA] Cleared previous data -> Exams: ${delExams.deletedCount}, Questions: ${delQuestions.deletedCount}, Attempts: ${delAttempts.deletedCount}, Answers: ${delAnswers.deletedCount}, Results: ${delResults.deletedCount}`
  );

  // Insert only the 35 BDA Situational questions
  const insertedQuestions = [];
  for (const q of parsed) {
    const doc = await Question.create({
      questionCode: `BDA-Q-${String(q.number).padStart(2, '0')}`,
      questionText: q.questionText,
      questionType: 'mcq_single',
      options: q.options,
      correctAnswer: q.correctAnswer,
      marks: 1,
      negativeMarks: 0,
      category: q.category,
      difficulty: q.difficulty,
      explanation: q.explanation,
      tags: ['bda', 'situational-judgement', q.category.toLowerCase()],
      status: 'published',
      textHash: normalizeQuestionTextHash(q.questionText),
      createdBy: admin._id,
      updatedBy: admin._id,
    });
    insertedQuestions.push(doc);
  }

  // Create the single BDA Situational Exam
  const exam = await Exam.create({
    title: 'BDA Situational Exam',
    slug: 'bda-situational-exam',
    description:
      'Situational Judgement Test (SJT) assessing Business Development Associate (BDA) and Senior BDA candidates across consultative selling, pipeline management, ethics, client ownership, and team leadership.',
    instructions:
      '1. This examination contains 35 situational multiple-choice questions (1 mark each, 35 marks total).\n2. You have 45 minutes to complete the test. The timer is controlled by the server.\n3. Passing benchmark is 24 out of 35 marks.\n4. There is no negative marking. Answers autosave automatically.',
    eligibility: 'Business Development Associate (BDA) & Senior BDA Candidates',
    category: 'Business Development',
    durationMinutes: 45,
    totalQuestions: 35,
    totalMarks: 35,
    passingMarks: 24,
    maxAttempts: 1,
    registrationConfig: {
      requireStudentId: false,
      requireInstitution: false,
      requireLogin: false,
      customFields: [],
    },
    settings: {
      negativeMarkingEnabled: false,
      negativeMarksPerQuestion: 0,
      shuffleQuestions: false,
      shuffleOptions: true,
      allowReview: true,
      allowBackNavigation: true,
      autoSubmitOnExpiry: true,
      resultVisibility: 'delayed',
      allowAnswerReview: false,
      showScoreAndGrade: false,
    },
    questionSelection: {
      mode: 'manual',
      manualQuestionIds: insertedQuestions.map((q) => q._id),
      randomRules: {
        categories: [],
        easyCount: 0,
        mediumCount: 0,
        hardCount: 0,
      },
    },
    status: 'published',
    createdBy: admin._id,
    updatedBy: admin._id,
  });

  console.log(
    `[SetupBDA] Created exam "${exam.title}" (ID: ${exam._id}) with ${insertedQuestions.length} published questions.`
  );

  await disconnectDatabase();
}

run().catch(async (err) => {
  console.error('[SetupBDA] Error:', err);
  await disconnectDatabase();
  process.exit(1);
});
