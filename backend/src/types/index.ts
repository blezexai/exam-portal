export type UserRole = 'admin' | 'student';
export type UserStatus = 'active' | 'inactive' | 'suspended';

export type OptionKey = 'A' | 'B' | 'C' | 'D';
export type QuestionType = 'mcq_single';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'draft' | 'published' | 'archived';

export type ExamStatus = 'draft' | 'scheduled' | 'published' | 'active' | 'closed' | 'archived';
export type QuestionSelectionMode = 'manual' | 'random';
export type ResultVisibility = 'immediate' | 'delayed';

export type AttemptStatus = 'in_progress' | 'submitting' | 'submitted' | 'expired';
export type SubmissionType = 'manual' | 'auto_timeout' | 'admin_closed';

export type AnswerPaletteStatus =
  | 'not_visited'
  | 'visited_unanswered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_and_marked';

export interface GradeThreshold {
  name: string;
  minPercentage: number;
  maxPercentage: number;
  description: string;
  color: string;
  isPassing: boolean;
}

export interface AuthJwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  name: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  errors?: Array<{ field?: string; message: string }>;
}
