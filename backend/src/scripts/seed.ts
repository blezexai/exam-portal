import { env } from '../config/env';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { User } from '../models/User';
import { Question } from '../models/Question';
import { Exam } from '../models/Exam';
import { ExamAttempt } from '../models/ExamAttempt';
import { StudentAnswer } from '../models/StudentAnswer';
import { Result } from '../models/Result';
import { SystemSettings, DEFAULT_GRADING_SCALE } from '../models/SystemSettings';
import { generateCode, generateOpaqueToken, hashPassword, normalizeQuestionTextHash, sha256 } from '../utils/crypto';
import { computeExamEvaluation } from '../services/evaluationService';
import { OptionKey, QuestionDifficulty } from '../types';

const SAMPLE_QUESTIONS: Array<{
  questionText: string;
  options: [string, string, string, string];
  correctAnswer: OptionKey;
  category: string;
  difficulty: QuestionDifficulty;
  explanation: string;
}> = [
  // JavaScript & TypeScript (11)
  {
    questionText: 'Which HTTP status code indicates that a request succeeded and a new resource was created?',
    options: ['200 OK', '201 Created', '204 No Content', '302 Found'],
    correctAnswer: 'B',
    category: 'Web & APIs',
    difficulty: 'easy',
    explanation: '201 Created indicates successful creation of a resource.',
  },
  {
    questionText: 'In TypeScript, which utility type constructs a type with all properties of T set to optional?',
    options: ['Required<T>', 'Readonly<T>', 'Partial<T>', 'Pick<T, K>'],
    correctAnswer: 'C',
    category: 'TypeScript',
    difficulty: 'easy',
    explanation: 'Partial<T> marks every property of T as optional.',
  },
  {
    questionText: 'What is the time complexity of looking up a key in an average-case hash table?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctAnswer: 'A',
    category: 'Algorithms',
    difficulty: 'easy',
    explanation: 'Hash tables provide O(1) average lookup time.',
  },
  {
    questionText: 'Which React hook is designed for memoizing an expensive computed value between renders?',
    options: ['useEffect', 'useRef', 'useMemo', 'useReducer'],
    correctAnswer: 'C',
    category: 'Frontend',
    difficulty: 'easy',
    explanation: 'useMemo caches the result of a calculation between re-renders.',
  },
  {
    questionText: 'Which SQL clause is used to filter grouped rows created by GROUP BY?',
    options: ['WHERE', 'HAVING', 'ORDER BY', 'DISTINCT'],
    correctAnswer: 'B',
    category: 'Databases',
    difficulty: 'easy',
    explanation: 'HAVING filters aggregated groups after GROUP BY.',
  },
  {
    questionText: 'Which attribute on a cookie prevents client-side JavaScript from reading it via document.cookie?',
    options: ['Secure', 'SameSite', 'HttpOnly', 'Path'],
    correctAnswer: 'C',
    category: 'Security',
    difficulty: 'easy',
    explanation: 'HttpOnly blocks JavaScript access to cookies, mitigating XSS token theft.',
  },
  {
    questionText: 'In Node.js, which phase of the event loop executes setImmediate() callbacks?',
    options: ['Timers phase', 'Poll phase', 'Check phase', 'Close callbacks phase'],
    correctAnswer: 'C',
    category: 'Node.js',
    difficulty: 'medium',
    explanation: 'setImmediate() callbacks run in the check phase after poll.',
  },
  {
    questionText: 'In MongoDB, what does creating a compound index { examId: 1, studentId: 1, attemptNumber: 1 } with unique: true guarantee?',
    options: [
      'Each exam can only have one student',
      'Each student can take only one exam total',
      'The combination of exam, student, and attempt number cannot be duplicated',
      'Queries on attemptNumber alone will fail',
    ],
    correctAnswer: 'C',
    category: 'Databases',
    difficulty: 'medium',
    explanation: 'A unique compound index enforces uniqueness across the tuple of fields.',
  },
  {
    questionText: 'Why must an examination countdown timer be validated on the backend server?',
    options: [
      'Because browsers cannot run setInterval',
      'Because client system clocks and browser state can be manipulated by the user',
      'Because JavaScript Date objects lack milliseconds',
      'Because HTTP does not support JSON timestamps',
    ],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'easy',
    explanation: 'Client clocks and local state are untrusted and can be altered.',
  },
  {
    questionText: 'Which cryptographic property makes an exam submission endpoint idempotent?',
    options: [
      'Atomic state transition and unique result constraint per attempt',
      'Using GET instead of POST',
      'Storing scores in localStorage',
      'Disabling HTTPS',
    ],
    correctAnswer: 'A',
    category: 'Web & APIs',
    difficulty: 'medium',
    explanation: 'Atomic compare-and-set plus a unique index prevents duplicate result creation.',
  },
  {
    questionText: 'In TypeScript, what does the `never` return type signify on a function?',
    options: [
      'The function returns undefined',
      'The function returns a Promise',
      'The function never completes normally (throws or loops forever)',
      'The function accepts zero arguments',
    ],
    correctAnswer: 'C',
    category: 'TypeScript',
    difficulty: 'medium',
    explanation: 'never represents values that never occur.',
  },
  {
    questionText: 'Which HTTP method is defined as both safe and idempotent in RFC 9110?',
    options: ['POST', 'PATCH', 'GET', 'CONNECT'],
    correctAnswer: 'C',
    category: 'Web & APIs',
    difficulty: 'easy',
    explanation: 'GET requests do not modify server state and are safe and idempotent.',
  },
  {
    questionText: 'What is the worst-case time complexity of Quicksort without randomized pivoting on an already sorted array?',
    options: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'],
    correctAnswer: 'C',
    category: 'Algorithms',
    difficulty: 'medium',
    explanation: 'Deterministic bad pivots cause unbalanced partitions and O(n^2) time.',
  },
  {
    questionText: 'Which WCAG 2.2 AA contrast ratio is required for normal-sized body text?',
    options: ['2.0 : 1', '3.0 : 1', '4.5 : 1', '7.0 : 1'],
    correctAnswer: 'C',
    category: 'Frontend',
    difficulty: 'medium',
    explanation: 'WCAG AA requires at least 4.5:1 contrast for normal text.',
  },
  {
    questionText: 'Which data structure is best suited for implementing Breadth-First Search (BFS) on a graph?',
    options: ['Stack', 'Queue', 'Min-Heap', 'Trie'],
    correctAnswer: 'B',
    category: 'Algorithms',
    difficulty: 'easy',
    explanation: 'BFS visits nodes level by level using a FIFO queue.',
  },
  {
    questionText: 'What does `bcrypt` use to protect stored passwords against rainbow table attacks?',
    options: ['Base64 encoding', 'Per-password random salt and adaptive work factor', 'MD5 truncation', 'Symmetric AES encryption'],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'easy',
    explanation: 'bcrypt embeds a unique random salt and tunable cost factor.',
  },
  {
    questionText: 'In Next.js App Router, which directive marks a module as a Client Component?',
    options: ['"use server"', '"use client"', '"use browser"', '"use hydrate"'],
    correctAnswer: 'B',
    category: 'Frontend',
    difficulty: 'easy',
    explanation: '"use client" declares the client boundary in Next.js App Router.',
  },
  {
    questionText: 'Which Mongoose method bypasses Mongoose document hydration and returns plain JS objects for faster read queries?',
    options: ['.exec()', '.lean()', '.populate()', '.select()'],
    correctAnswer: 'B',
    category: 'Databases',
    difficulty: 'medium',
    explanation: '.lean() returns plain objects without Mongoose Document overhead.',
  },
  {
    questionText: 'What is the primary purpose of a CORS `Access-Control-Allow-Credentials: true` header?',
    options: [
      'Allow any wildcard origin to read responses',
      'Allow browsers to send cookies and authorization headers on cross-origin requests to an explicit origin',
      'Compress JSON payloads',
      'Cache preflight responses forever',
    ],
    correctAnswer: 'B',
    category: 'Web & APIs',
    difficulty: 'medium',
    explanation: 'Credentials mode permits cookies/auth headers when origin is explicitly matched.',
  },
  {
    questionText: 'Which sorting algorithm guarantees O(n log n) worst-case time complexity and is stable?',
    options: ['Merge Sort', 'Heap Sort', 'Selection Sort', 'Bubble Sort'],
    correctAnswer: 'A',
    category: 'Algorithms',
    difficulty: 'medium',
    explanation: 'Merge Sort is stable and runs in O(n log n) in all cases.',
  },
  {
    questionText: 'In Express.js, how is an error-handling middleware distinguished from regular middleware?',
    options: [
      'It is named handleError',
      'It accepts 4 parameters: (err, req, res, next)',
      'It returns a Promise',
      'It is registered with app.error()',
    ],
    correctAnswer: 'B',
    category: 'Node.js',
    difficulty: 'easy',
    explanation: 'Express identifies error handlers by an arity of 4 parameters.',
  },
  {
    questionText: 'Which ARIA attribute informs assistive technologies that an input value failed validation?',
    options: ['aria-hidden="true"', 'aria-invalid="true"', 'aria-busy="true"', 'aria-expanded="false"'],
    correctAnswer: 'B',
    category: 'Frontend',
    difficulty: 'medium',
    explanation: 'aria-invalid="true" marks an input with a validation error.',
  },
  {
    questionText: 'What happens in MongoDB if you run an aggregation pipeline with `$unwind` on an empty array without `preserveNullAndEmptyArrays`?',
    options: [
      'It emits one document with null',
      'The document is omitted from the pipeline output',
      'MongoDB throws a runtime error',
      'The array is converted to a string',
    ],
    correctAnswer: 'B',
    category: 'Databases',
    difficulty: 'hard',
    explanation: 'By default $unwind drops documents whose array field is empty or missing.',
  },
  {
    questionText: 'Which attack is mitigated by verifying `crypto.timingSafeEqual` on secret tokens?',
    options: [
      'SQL Injection',
      'Timing side-channel attacks',
      'Cross-Site Scripting',
      'DNS Cache Poisoning',
    ],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'hard',
    explanation: 'Constant-time comparison prevents attackers from inferring token bytes via response latency.',
  },
  {
    questionText: 'In TypeScript, what does `keyof T` produce when `T` is `{ id: number; name: string }`?',
    options: ['string[]', '"id" | "name"', '{ id: string; name: string }', 'number | string'],
    correctAnswer: 'B',
    category: 'TypeScript',
    difficulty: 'easy',
    explanation: 'keyof produces a union of the property name literal types.',
  },
  {
    questionText: 'Which HTTP header instructs browsers to prevent clickjacking by restricting iframe embedding?',
    options: ['X-Content-Type-Options', 'X-Frame-Options', 'ETag', 'Accept-Encoding'],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'medium',
    explanation: 'X-Frame-Options (or CSP frame-ancestors) controls framing.',
  },
  {
    questionText: 'What is the amortized time complexity of pushing an element onto a dynamic array (e.g., JS Array / C++ vector)?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n^2)'],
    correctAnswer: 'A',
    category: 'Algorithms',
    difficulty: 'medium',
    explanation: 'Geometric capacity doubling yields O(1) amortized append.',
  },
  {
    questionText: 'Which CSS media feature detects whether the user has requested minimal animations in their OS settings?',
    options: ['prefers-color-scheme', 'prefers-reduced-motion', 'hover: none', 'pointer: coarse'],
    correctAnswer: 'B',
    category: 'Frontend',
    difficulty: 'easy',
    explanation: 'prefers-reduced-motion allows disabling or minimizing motion.',
  },
  {
    questionText: 'In JWT authentication, what is the role of the signature segment?',
    options: [
      'It encrypts the payload so nobody can decode base64',
      'It verifies token integrity and authenticity against tampering',
      'It compresses the header',
      'It stores the user password',
    ],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'medium',
    explanation: 'JWT signatures verify authenticity/integrity; payloads are signed, not encrypted (JWS).',
  },
  {
    questionText: 'Which Node.js built-in module provides `createHash` and `randomBytes`?',
    options: ['fs', 'path', 'crypto', 'buffer'],
    correctAnswer: 'C',
    category: 'Node.js',
    difficulty: 'easy',
    explanation: 'Node’s crypto module exposes hashing and CSPRNG utilities.',
  },
  {
    questionText: 'What does `Promise.allSettled(promises)` resolve to when one promise rejects?',
    options: [
      'It immediately rejects with that error',
      'It resolves with an array describing the fulfilled or rejected outcome of every promise',
      'It cancels the remaining promises',
      'It retries the failed promise once',
    ],
    correctAnswer: 'B',
    category: 'TypeScript',
    difficulty: 'medium',
    explanation: 'Promise.allSettled waits for all promises and reports status/value/reason for each.',
  },
  {
    questionText: 'In database indexing, why does a B-tree index accelerate range queries like `submittedAt >= X AND submittedAt <= Y`?',
    options: [
      'B-tree keys are stored in sorted order across leaf nodes',
      'B-trees hash keys into random buckets',
      'B-trees duplicate the entire table in RAM',
      'B-trees only index string fields',
    ],
    correctAnswer: 'A',
    category: 'Databases',
    difficulty: 'hard',
    explanation: 'Sorted B-tree leaves support efficient ordered range scans.',
  },
  {
    questionText: 'Which HTTP status code is most appropriate when a client attempts an already-completed one-time action that conflicts with current resource state?',
    options: ['200 OK', '404 Not Found', '409 Conflict', '502 Bad Gateway'],
    correctAnswer: 'C',
    category: 'Web & APIs',
    difficulty: 'medium',
    explanation: '409 Conflict indicates a request conflicts with the current state of the target resource.',
  },
  {
    questionText: 'In Graph theory, Dijkstra’s algorithm fails to guarantee shortest paths when the graph contains:',
    options: ['Cycles', 'Negative edge weights', 'Disconnected components', 'Directed edges'],
    correctAnswer: 'B',
    category: 'Algorithms',
    difficulty: 'hard',
    explanation: 'Dijkstra assumes monotonic non-negative edge weights.',
  },
  {
    questionText: 'Which React pattern prevents stale closure bugs inside `setInterval` callbacks?',
    options: [
      'Calling setState inside render',
      'Using functional state updates or storing mutable references in useRef',
      'Using Math.random() as a key',
      'Removing dependency arrays from all hooks',
    ],
    correctAnswer: 'B',
    category: 'Frontend',
    difficulty: 'hard',
    explanation: 'Functional updates and refs avoid reading stale closed-over state.',
  },
  {
    questionText: 'What is the purpose of rate limiting on authentication endpoints like `/api/auth/login`?',
    options: [
      'Improve CSS rendering speed',
      'Mitigate brute-force and credential stuffing attacks',
      'Reduce database disk size',
      'Bypass TLS handshakes',
    ],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'easy',
    explanation: 'Rate limiting throttles automated password-guessing attempts.',
  },
  {
    questionText: 'In MongoDB, which operator atomically finds a single matching document and applies an update before returning the document?',
    options: ['findOneAndUpdate', 'insertMany', 'aggregate', 'countDocuments'],
    correctAnswer: 'A',
    category: 'Databases',
    difficulty: 'medium',
    explanation: 'findOneAndUpdate executes an atomic find-and-modify operation.',
  },
  {
    questionText: 'Which TypeScript feature narrows a union type using a discriminant literal property (e.g., `status: "submitted" | "in_progress"`)?',
    options: ['Type assertion', 'Discriminated union narrowing', 'Namespace merging', 'Decorator reflection'],
    correctAnswer: 'B',
    category: 'TypeScript',
    difficulty: 'hard',
    explanation: 'Checking a shared literal discriminant narrows union members safely.',
  },
  {
    questionText: 'Why should production error responses omit raw stack traces?',
    options: [
      'Stack traces increase JSON whitespace',
      'Stack traces leak internal file paths, dependencies, and implementation details to attackers',
      'Browsers cannot parse multiline strings',
      'Express strips error messages automatically',
    ],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'easy',
    explanation: 'Exposing stack traces aids reconnaissance; log internally and return safe messages.',
  },
  {
    questionText: 'What is the minimum number of comparisons needed to find an element in a sorted array of 1,024 elements using binary search?',
    options: ['At most ~10', 'At least 512', '1,024', '256'],
    correctAnswer: 'A',
    category: 'Algorithms',
    difficulty: 'easy',
    explanation: 'log2(1024) = 10 steps in the worst case.',
  },
  {
    questionText: 'In REST API design, what does pagination with `page` and `limit` prevent?',
    options: [
      'Schema validation',
      'Unbounded memory consumption and slow responses on large collections',
      'Database indexing',
      'CORS preflight requests',
    ],
    correctAnswer: 'B',
    category: 'Web & APIs',
    difficulty: 'easy',
    explanation: 'Pagination bounds payload size and database scan cost.',
  },
  {
    questionText: 'Which Node.js stream type allows both reading from and writing to the same stream independently?',
    options: ['Readable', 'Writable', 'Duplex', 'PassThrough only'],
    correctAnswer: 'C',
    category: 'Node.js',
    difficulty: 'hard',
    explanation: 'Duplex streams implement both Readable and Writable interfaces.',
  },
  {
    questionText: 'In automated exam evaluation, why must the student’s score never be trusted from the frontend client?',
    options: [
      'Frontend JavaScript cannot add decimal numbers',
      'A user can tamper with network requests or frontend code to forge arbitrary scores',
      'JSON does not support boolean values',
      'MongoDB rejects numbers from browsers',
    ],
    correctAnswer: 'B',
    category: 'Security',
    difficulty: 'easy',
    explanation: 'Evaluation must always occur on the server against stored answer keys.',
  },
  {
    questionText: 'Which MongoDB aggregation stage groups documents by a specified expression and computes accumulators like `$avg` and `$sum`?',
    options: ['$project', '$match', '$group', '$sort'],
    correctAnswer: 'C',
    category: 'Databases',
    difficulty: 'medium',
    explanation: '$group aggregates documents by _id and runs accumulator operators.',
  },
];

async function seed() {
  if (env.isProd) {
    throw new Error('Refusing to run development seed script in NODE_ENV=production!');
  }

  await connectDatabase();
  console.log('[Seed] Connected. Preparing development seed data...');

  await Promise.all([
    User.deleteMany({}),
    Question.deleteMany({}),
    Exam.deleteMany({}),
    ExamAttempt.deleteMany({}),
    StudentAnswer.deleteMany({}),
    Result.deleteMany({}),
    SystemSettings.deleteMany({}),
  ]);

  await SystemSettings.create({
    key: 'global',
    gradingScale: DEFAULT_GRADING_SCALE,
  });

  const adminPass = process.env.DEV_ADMIN_PASSWORD || 'Admin@12345';
  const studentPass = process.env.DEV_STUDENT_PASSWORD || 'Student@12345';

  const admin = await User.create({
    name: 'Platform Administrator',
    email: 'admin@assesspro.local',
    phone: '+15550000001',
    passwordHash: await hashPassword(adminPass),
    role: 'admin',
    status: 'active',
  });

  const createdQuestions = [];
  for (let i = 0; i < SAMPLE_QUESTIONS.length; i++) {
    const q = SAMPLE_QUESTIONS[i];
    const doc = await Question.create({
      questionCode: `Q-2026-${String(i + 1).padStart(4, '0')}`,
      questionText: q.questionText,
      questionType: 'mcq_single',
      options: [
        { key: 'A', text: q.options[0] },
        { key: 'B', text: q.options[1] },
        { key: 'C', text: q.options[2] },
        { key: 'D', text: q.options[3] },
      ],
      correctAnswer: q.correctAnswer,
      marks: 1,
      negativeMarks: 0.25,
      category: q.category,
      difficulty: q.difficulty,
      explanation: q.explanation,
      tags: [q.category.toLowerCase(), q.difficulty],
      status: 'published',
      textHash: normalizeQuestionTextHash(q.questionText),
      createdBy: admin._id,
      updatedBy: admin._id,
    });
    createdQuestions.push(doc);
  }

  const mainExam = await Exam.create({
    title: 'Full-Stack Software Engineering Assessment',
    slug: 'full-stack-software-engineering-assessment',
    description:
      'Comprehensive 40-question MCQ examination covering TypeScript, Algorithms, Databases, Node.js, Frontend Accessibility, and Application Security.',
    instructions:
      '1. This examination contains 40 multiple-choice questions totaling 40 marks.\n2. Duration is 45 minutes. Timer is server-controlled.\n3. You may mark questions for review and navigate freely.\n4. Answers autosave automatically.',
    eligibility: 'Open to Software Engineering & Computer Science candidates',
    category: 'Software Engineering',
    durationMinutes: 45,
    totalQuestions: 40,
    totalMarks: 40,
    passingMarks: 15,
    maxAttempts: 2,
    registrationConfig: {
      requireStudentId: false,
      requireInstitution: false,
      requireLogin: false,
      customFields: [],
    },
    settings: {
      negativeMarkingEnabled: false,
      negativeMarksPerQuestion: 0.25,
      shuffleQuestions: true,
      shuffleOptions: false,
      allowReview: true,
      allowBackNavigation: true,
      autoSubmitOnExpiry: true,
      resultVisibility: 'immediate',
      allowAnswerReview: false,
      showScoreAndGrade: true,
    },
    questionSelection: {
      mode: 'manual',
      manualQuestionIds: createdQuestions.slice(0, 40).map((q) => q._id),
      randomRules: { categories: [], easyCount: 0, mediumCount: 0, hardCount: 0 },
    },
    status: 'published',
    createdBy: admin._id,
    updatedBy: admin._id,
  });

  await Exam.create({
    title: 'Web Security & APIs Quick Screening',
    slug: 'web-security-apis-screening',
    description: 'Focused 10-question assessment on web security, authentication, and REST APIs.',
    instructions: '10 questions in 15 minutes. No negative marking.',
    eligibility: 'All Candidates',
    category: 'Security',
    durationMinutes: 15,
    totalQuestions: 10,
    totalMarks: 10,
    passingMarks: 5,
    maxAttempts: 1,
    settings: {
      negativeMarkingEnabled: false,
      negativeMarksPerQuestion: 0,
      shuffleQuestions: true,
      shuffleOptions: true,
      allowReview: true,
      allowBackNavigation: true,
      autoSubmitOnExpiry: true,
      resultVisibility: 'immediate',
      allowAnswerReview: false,
      showScoreAndGrade: true,
    },
    questionSelection: {
      mode: 'random',
      manualQuestionIds: [],
      randomRules: { categories: ['Security', 'Web & APIs'], easyCount: 5, mediumCount: 4, hardCount: 1 },
    },
    status: 'published',
    createdBy: admin._id,
    updatedBy: admin._id,
  });

  // Sample students and historical evaluated results
  const sampleStudents = [
    { name: 'Aarav Patel', email: 'aarav.patel@example.com', phone: '+15551112201', sid: 'STU-101', inst: 'State Tech University', accuracy: 0.95 },
    { name: 'Maya Lin', email: 'maya.lin@example.com', phone: '+15551112202', sid: 'STU-102', inst: 'Pacific Institute', accuracy: 0.82 },
    { name: 'Liam OConnor', email: 'liam.oconnor@example.com', phone: '+15551112203', sid: 'STU-103', inst: 'North Engineering College', accuracy: 0.65 },
    { name: 'Sofia Rodriguez', email: 'sofia.r@example.com', phone: '+15551112204', sid: 'STU-104', inst: 'Metro University', accuracy: 0.45 },
    { name: 'Noah Kim', email: 'noah.kim@example.com', phone: '+15551112205', sid: 'STU-105', inst: 'Central Academy', accuracy: 0.25 },
  ];

  const examQuestions = createdQuestions.slice(0, 40);

  for (let sIdx = 0; sIdx < sampleStudents.length; sIdx++) {
    const s = sampleStudents[sIdx];
    const studentDoc = await User.create({
      name: s.name,
      email: s.email,
      phone: s.phone,
      studentIdCode: s.sid,
      institution: s.inst,
      passwordHash: await hashPassword(studentPass),
      role: 'student',
      status: 'active',
    });

    const daysAgo = (sampleStudents.length - sIdx) * 86400000;
    const startedAt = new Date(Date.now() - daysAgo - 1500000);
    const submittedAt = new Date(Date.now() - daysAgo);

    const attempt = await ExamAttempt.create({
      studentId: studentDoc._id,
      examId: mainExam._id,
      attemptNumber: 1,
      attemptTokenHash: sha256(generateOpaqueToken(16)),
      assignedQuestions: examQuestions.map((q, order) => ({
        questionId: q._id,
        order,
        optionOrder: ['A', 'B', 'C', 'D'],
      })),
      startedAt,
      serverDeadline: new Date(startedAt.getTime() + 45 * 60000),
      submittedAt,
      status: 'submitted',
      submissionType: 'manual',
      registrationSnapshot: {
        fullName: s.name,
        email: s.email,
        phone: s.phone,
        studentIdCode: s.sid,
        institution: s.inst,
      },
      lastActiveAt: submittedAt,
    });

    const answersPayload = examQuestions.map((q, qIdx) => {
      const isSkip = qIdx === 39 && sIdx > 2;
      const isRight = !isSkip && qIdx / 40 < s.accuracy;
      const wrongPick: OptionKey = q.correctAnswer === 'A' ? 'B' : 'A';
      const selectedAnswer: OptionKey | null = isSkip ? null : isRight ? q.correctAnswer : wrongPick;
      return {
        attemptId: attempt._id,
        questionId: q._id,
        selectedAnswer,
        status: selectedAnswer ? ('answered' as const) : ('visited_unanswered' as const),
        markedForReview: false,
        timeSpentSeconds: 20 + ((qIdx + sIdx) % 35),
        savedAt: submittedAt,
      };
    });

    await StudentAnswer.insertMany(answersPayload);

    const evalOut = computeExamEvaluation({
      questions: examQuestions.map((q) => ({
        questionId: String(q._id),
        questionCode: q.questionCode,
        questionText: q.questionText,
        correctAnswer: q.correctAnswer,
        marks: q.marks,
        negativeMarks: q.negativeMarks,
      })),
      answers: answersPayload.map((a) => ({
        questionId: String(a.questionId),
        selectedAnswer: a.selectedAnswer,
        timeSpentSeconds: a.timeSpentSeconds,
      })),
      totalExamMarks: mainExam.totalMarks,
      passingMarks: mainExam.passingMarks,
      negativeMarkingEnabled: false,
      defaultNegativeMarksPerQuestion: 0,
      gradingScale: DEFAULT_GRADING_SCALE,
    });

    await Result.create({
      resultCode: generateCode('RES'),
      accessTokenHash: sha256(generateOpaqueToken(16)),
      attemptId: attempt._id,
      studentId: studentDoc._id,
      examId: mainExam._id,
      ...evalOut,
      timeTakenSeconds: Math.floor((submittedAt.getTime() - startedAt.getTime()) / 1000),
      submittedAt,
    });
  }

  console.log('[Seed] Seed complete!');
  console.log(`[Seed] Dev Admin Login -> email: admin@assesspro.local | password: ${adminPass}`);
  console.log(`[Seed] Dev Student Login -> email: aarav.patel@example.com | password: ${studentPass}`);
  await disconnectDatabase();
}

seed().catch(async (err) => {
  console.error('[Seed] Error:', err);
  await disconnectDatabase();
  process.exit(1);
});
