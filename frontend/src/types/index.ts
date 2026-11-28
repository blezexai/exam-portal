export type UserRole = 'admin' | 'student';
export type OptionKey = 'A' | 'B' | 'C' | 'D';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'draft' | 'published' | 'archived';
export type ExamStatus = 'draft' | 'scheduled' | 'published' | 'active' | 'closed' | 'archived';

export type AnswerPaletteStatus =
  | 'not_visited'
  | 'visited_unanswered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_and_marked';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  studentIdCode?: string;
  institution?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CustomRegistrationField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'select';
  required: boolean;
  options?: string[];
}

export interface PublicExam {
  _id: string;
  title: string;
  slug: string;
  description: string;
  instructions: string;
  eligibility?: string;
  category: string;
  durationMinutes: number;
  totalQuestions: number;
  totalMarks: number;
  passingMarks: number;
  startDate?: string;
  endDate?: string;
  maxAttempts: number;
  status: ExamStatus;
  registrationConfig: {
    requireStudentId: boolean;
    requireInstitution: boolean;
    requireLogin: boolean;
    customFields: CustomRegistrationField[];
  };
  settings: {
    negativeMarkingEnabled: boolean;
    negativeMarksPerQuestion: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowReview: boolean;
    allowBackNavigation: boolean;
    autoSubmitOnExpiry: boolean;
    resultVisibility: 'immediate' | 'delayed';
    allowAnswerReview: boolean;
    showScoreAndGrade: boolean;
  };
}

export interface AttemptQuestion {
  index: number;
  questionId: string;
  questionCode: string;
  questionText: string;
  imageUrl?: string;
  marks: number;
  options: Array<{ key: OptionKey; text: string }>;
  selectedAnswer: OptionKey | null;
  markedForReview: boolean;
  paletteStatus: AnswerPaletteStatus;
}

export interface AttemptWorkspace {
  status: 'in_progress' | 'submitted' | 'expired';
  expired: boolean;
  attemptId?: string;
  studentName?: string;
  startedAt?: string;
  serverDeadline?: string;
  serverNow?: string;
  remainingSeconds?: number;
  exam?: {
    id: string;
    title: string;
    durationMinutes: number;
    totalQuestions: number;
    totalMarks: number;
    settings: {
      allowReview: boolean;
      allowBackNavigation: boolean;
      autoSubmitOnExpiry: boolean;
      negativeMarkingEnabled: boolean;
      negativeMarksPerQuestion: number;
    };
  };
  questions?: AttemptQuestion[];
  resultId?: string;
  resultCode?: string;
  resultAccessToken?: string;
}

export interface StudentResultView {
  id: string;
  resultCode: string;
  examTitle: string;
  examCategory: string;
  studentName: string;
  studentEmail: string;
  studentIdCode?: string;
  examDate: string;
  submittedAt: string;
  timeTakenSeconds: number;
  resultVisibility: 'immediate' | 'delayed';
  showScoreAndGrade: boolean;
  features: {
    allowPdfDownload: boolean;
    allowEmailResult: boolean;
    allowVerificationShare: boolean;
  };
  summary: {
    totalQuestions: number;
    attemptedCount: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    totalMarks: number | null;
    marksObtained: number | null;
    percentage: number | null;
    grade: string | null;
    gradeColor: string | null;
    gradeDescription: string | null;
    passed: boolean;
  } | null;
}

export interface GradeThreshold {
  name: string;
  minPercentage: number;
  maxPercentage: number;
  description: string;
  color: string;
  isPassing: boolean;
}
