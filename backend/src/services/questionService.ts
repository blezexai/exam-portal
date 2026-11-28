import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { Question, IQuestion } from '../models/Question';
import { Exam } from '../models/Exam';
import { Result } from '../models/Result';
import { AppError } from '../utils/AppError';
import { generateCode, normalizeQuestionTextHash } from '../utils/crypto';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './auditService';
import { OptionKey, QuestionDifficulty, QuestionStatus } from '../types';

export interface QuestionFilterQuery {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  difficulty?: string;
  status?: string;
  sortBy?: string;
  sortOrder?: string;
}

export async function listQuestions(query: QuestionFilterQuery) {
  const { page, limit, skip } = parsePagination(query as Record<string, unknown>, 20, 100);
  const filter: Record<string, unknown> = {};

  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  if (query.category && query.category !== 'all') {
    filter.category = query.category;
  }
  if (query.difficulty && query.difficulty !== 'all') {
    filter.difficulty = query.difficulty;
  }
  if (query.search && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { questionText: { $regex: escaped, $options: 'i' } },
      { questionCode: { $regex: escaped, $options: 'i' } },
      { category: { $regex: escaped, $options: 'i' } },
      { tags: { $elemMatch: { $regex: escaped, $options: 'i' } } },
    ];
  }

  const allowedSort: Record<string, string> = {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
    marks: 'marks',
    difficulty: 'difficulty',
    category: 'category',
    status: 'status',
  };
  const sortField = allowedSort[query.sortBy || 'createdAt'] || 'createdAt';
  const sortDir = query.sortOrder === 'asc' ? 1 : -1;

  const [items, total, categories] = await Promise.all([
    Question.find(filter).sort({ [sortField]: sortDir }).skip(skip).limit(limit).lean(),
    Question.countDocuments(filter),
    Question.distinct('category'),
  ]);

  return {
    items,
    categories: categories.filter(Boolean).sort(),
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getQuestionById(questionId: string) {
  const question = await Question.findById(questionId).lean();
  if (!question) {
    throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');
  }
  return question;
}

function validateCompleteForPublish(q: Pick<IQuestion, 'questionText' | 'options' | 'correctAnswer' | 'marks' | 'category'>) {
  if (!q.questionText?.trim()) {
    throw new AppError('Question text is required before publishing.', 400, 'INCOMPLETE_QUESTION');
  }
  if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some((o) => !o.text?.trim())) {
    throw new AppError('All 4 options must be non-empty before publishing.', 400, 'INCOMPLETE_QUESTION');
  }
  const keys = q.options.map((o) => o.key);
  if (!keys.includes(q.correctAnswer)) {
    throw new AppError('Correct answer must match one of the options.', 400, 'INCOMPLETE_QUESTION');
  }
  if (!q.marks || q.marks <= 0) {
    throw new AppError('Question marks must be greater than zero.', 400, 'INCOMPLETE_QUESTION');
  }
  if (!q.category?.trim()) {
    throw new AppError('Question category is required.', 400, 'INCOMPLETE_QUESTION');
  }
}

export async function createQuestion(
  input: {
    questionText: string;
    questionType?: 'mcq_single';
    options: Array<{ key: OptionKey; text: string }>;
    correctAnswer: OptionKey;
    marks: number;
    negativeMarks?: number;
    category: string;
    difficulty: QuestionDifficulty;
    explanation?: string;
    imageUrl?: string;
    tags?: string[];
    status?: QuestionStatus;
  },
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const textHash = normalizeQuestionTextHash(input.questionText);
  const duplicate = await Question.findOne({ textHash, status: { $ne: 'archived' } })
    .select('questionCode questionText')
    .lean();

  if (input.status === 'published') {
    validateCompleteForPublish({
      questionText: input.questionText,
      options: input.options,
      correctAnswer: input.correctAnswer,
      marks: input.marks,
      category: input.category,
    });
  }

  const question = await Question.create({
    questionCode: generateCode('Q'),
    questionText: input.questionText,
    questionType: input.questionType || 'mcq_single',
    options: input.options,
    correctAnswer: input.correctAnswer,
    marks: input.marks,
    negativeMarks: input.negativeMarks ?? 0,
    category: input.category,
    difficulty: input.difficulty,
    explanation: input.explanation || '',
    imageUrl: input.imageUrl || '',
    tags: input.tags || [],
    status: input.status || 'draft',
    textHash,
    createdBy: admin.id,
    updatedBy: admin.id,
  });

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'QUESTION_CREATED',
    entityType: 'question',
    entityId: String(question._id),
    description: `Created question ${question.questionCode} (${question.status})`,
    newValues: { questionCode: question.questionCode, category: question.category, status: question.status },
    ipAddress,
  });

  return {
    question,
    duplicateWarning: duplicate
      ? `A similar question (${duplicate.questionCode}) already exists in the bank.`
      : undefined,
  };
}

export async function updateQuestion(
  questionId: string,
  updates: Partial<{
    questionText: string;
    options: Array<{ key: OptionKey; text: string }>;
    correctAnswer: OptionKey;
    marks: number;
    negativeMarks: number;
    category: string;
    difficulty: QuestionDifficulty;
    explanation: string;
    imageUrl: string;
    tags: string[];
    status: QuestionStatus;
  }>,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const question = await Question.findById(questionId);
  if (!question) {
    throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');
  }

  const prevSnapshot = {
    questionText: question.questionText,
    correctAnswer: question.correctAnswer,
    marks: question.marks,
    status: question.status,
  };

  if (updates.questionText !== undefined) {
    question.questionText = updates.questionText;
    question.textHash = normalizeQuestionTextHash(updates.questionText);
  }
  if (updates.options !== undefined) question.options = updates.options;
  if (updates.correctAnswer !== undefined) question.correctAnswer = updates.correctAnswer;
  if (updates.marks !== undefined) question.marks = updates.marks;
  if (updates.negativeMarks !== undefined) question.negativeMarks = updates.negativeMarks;
  if (updates.category !== undefined) question.category = updates.category;
  if (updates.difficulty !== undefined) question.difficulty = updates.difficulty;
  if (updates.explanation !== undefined) question.explanation = updates.explanation;
  if (updates.imageUrl !== undefined) question.imageUrl = updates.imageUrl;
  if (updates.tags !== undefined) question.tags = updates.tags;
  if (updates.status !== undefined) question.status = updates.status;
  question.updatedBy = new mongoose.Types.ObjectId(admin.id);

  if (question.status === 'published') {
    validateCompleteForPublish(question);
  }

  await question.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'QUESTION_UPDATED',
    entityType: 'question',
    entityId: String(question._id),
    description: `Updated question ${question.questionCode}`,
    previousValues: prevSnapshot,
    newValues: {
      questionText: question.questionText,
      correctAnswer: question.correctAnswer,
      marks: question.marks,
      status: question.status,
    },
    ipAddress,
  });

  return question;
}

export async function changeQuestionStatus(
  questionId: string,
  status: QuestionStatus,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const question = await Question.findById(questionId);
  if (!question) {
    throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');
  }

  const prevStatus = question.status;
  if (status === 'published') {
    validateCompleteForPublish(question);
  }

  question.status = status;
  question.updatedBy = new mongoose.Types.ObjectId(admin.id);
  await question.save();

  const actionMap: Record<QuestionStatus, string> = {
    published: 'QUESTION_PUBLISHED',
    draft: 'QUESTION_UNPUBLISHED',
    archived: 'QUESTION_ARCHIVED',
  };

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: actionMap[status],
    entityType: 'question',
    entityId: String(question._id),
    description: `Changed question ${question.questionCode} status from ${prevStatus} to ${status}`,
    previousValues: { status: prevStatus },
    newValues: { status },
    ipAddress,
  });

  return question;
}

export async function deleteQuestion(
  questionId: string,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const question = await Question.findById(questionId);
  if (!question) {
    throw new AppError('Question not found.', 404, 'QUESTION_NOT_FOUND');
  }

  const [usedInResults, assignedToExams] = await Promise.all([
    Result.exists({ 'questionBreakdown.questionId': question._id }),
    Exam.exists({ 'questionSelection.manualQuestionIds': question._id }),
  ]);

  if (usedInResults || assignedToExams) {
    throw new AppError(
      'This question is referenced by existing exams or historical results. Archive it instead of deleting.',
      409,
      'QUESTION_IN_USE'
    );
  }

  await question.deleteOne();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'QUESTION_DELETED',
    entityType: 'question',
    entityId: questionId,
    description: `Deleted question ${question.questionCode}`,
    previousValues: { questionCode: question.questionCode, questionText: question.questionText },
    ipAddress,
  });
}

export async function bulkQuestionAction(
  questionIds: string[],
  action: 'publish' | 'unpublish' | 'archive',
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const targetStatus: QuestionStatus =
    action === 'publish' ? 'published' : action === 'unpublish' ? 'draft' : 'archived';

  const questions = await Question.find({ _id: { $in: questionIds } });
  let updatedCount = 0;

  for (const q of questions) {
    if (targetStatus === 'published') {
      validateCompleteForPublish(q);
    }
    q.status = targetStatus;
    q.updatedBy = new mongoose.Types.ObjectId(admin.id);
    await q.save();
    updatedCount += 1;
  }

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: `QUESTIONS_BULK_${action.toUpperCase()}`,
    entityType: 'question',
    description: `Bulk ${action} applied to ${updatedCount} questions`,
    newValues: { questionIds, status: targetStatus },
    ipAddress,
  });

  return { updatedCount };
}

export async function importQuestionsFromBuffer(
  buffer: Buffer,
  filename: string,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const workbook = new ExcelJS.Workbook();
  const lower = filename.toLowerCase();

  if (lower.endsWith('.csv')) {
    const { Readable } = await import('stream');
    await workbook.csv.read(Readable.from(buffer));
  } else {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    throw new AppError('Uploaded file is empty or missing data rows.', 400, 'EMPTY_IMPORT_FILE');
  }

  const headerRow = sheet.getRow(1);
  const headers: Record<string, number> = {};
  headerRow.eachCell((cell, colNumber) => {
    const name = String(cell.value || '').trim().toLowerCase();
    if (name) headers[name] = colNumber;
  });

  const requiredCols = ['questiontext', 'optiona', 'optionb', 'optionc', 'optiond', 'correctanswer', 'category'];
  for (const col of requiredCols) {
    if (!headers[col]) {
      throw new AppError(
        `Missing required column "${col}". Required columns: questionText, optionA, optionB, optionC, optionD, correctAnswer, category`,
        400,
        'INVALID_IMPORT_HEADERS'
      );
    }
  }

  const created: string[] = [];
  const errors: Array<{ row: number; message: string }> = [];
  const warnings: Array<{ row: number; message: string }> = [];

  for (let rowNum = 2; rowNum <= sheet.rowCount; rowNum++) {
    const row = sheet.getRow(rowNum);
    const getCell = (colName: string) => {
      const idx = headers[colName];
      return idx ? String(row.getCell(idx).text || row.getCell(idx).value || '').trim() : '';
    };

    const questionText = getCell('questiontext');
    if (!questionText) continue;

    const optionA = getCell('optiona');
    const optionB = getCell('optionb');
    const optionC = getCell('optionc');
    const optionD = getCell('optiond');
    const correctAnswer = getCell('correctanswer').toUpperCase() as OptionKey;
    const category = getCell('category') || 'General';
    const difficulty = (getCell('difficulty').toLowerCase() || 'medium') as QuestionDifficulty;
    const marks = Number(getCell('marks') || 1);
    const negativeMarks = Number(getCell('negativemarks') || 0);
    const explanation = getCell('explanation');
    const tagsRaw = getCell('tags');
    const statusRaw = (getCell('status').toLowerCase() || 'draft') as QuestionStatus;

    if (!optionA || !optionB || !optionC || !optionD) {
      errors.push({ row: rowNum, message: 'All four options (A-D) are required.' });
      continue;
    }
    if (!['A', 'B', 'C', 'D'].includes(correctAnswer)) {
      errors.push({ row: rowNum, message: 'correctAnswer must be A, B, C, or D.' });
      continue;
    }
    if (!['easy', 'medium', 'hard'].includes(difficulty)) {
      errors.push({ row: rowNum, message: 'difficulty must be easy, medium, or hard.' });
      continue;
    }
    if (!Number.isFinite(marks) || marks <= 0) {
      errors.push({ row: rowNum, message: 'marks must be a positive number.' });
      continue;
    }

    const textHash = normalizeQuestionTextHash(questionText);
    const dup = await Question.findOne({ textHash, status: { $ne: 'archived' } }).select('questionCode').lean();
    if (dup) {
      warnings.push({ row: rowNum, message: `Potential duplicate of ${dup.questionCode}` });
    }

    const q = await Question.create({
      questionCode: generateCode('Q'),
      questionText,
      questionType: 'mcq_single',
      options: [
        { key: 'A', text: optionA },
        { key: 'B', text: optionB },
        { key: 'C', text: optionC },
        { key: 'D', text: optionD },
      ],
      correctAnswer,
      marks,
      negativeMarks: Number.isFinite(negativeMarks) && negativeMarks >= 0 ? negativeMarks : 0,
      category,
      difficulty,
      explanation,
      tags: tagsRaw ? tagsRaw.split(',').map((t) => t.trim()).filter(Boolean) : [],
      status: ['draft', 'published', 'archived'].includes(statusRaw) ? statusRaw : 'draft',
      textHash,
      createdBy: admin.id,
      updatedBy: admin.id,
    });
    created.push(q.questionCode);
  }

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'QUESTIONS_IMPORTED',
    entityType: 'question',
    description: `Imported ${created.length} questions from ${filename}`,
    newValues: { importedCount: created.length, errorCount: errors.length },
    ipAddress,
  });

  return {
    importedCount: created.length,
    errors,
    warnings,
  };
}

export async function exportQuestionsWorkbook(format: 'csv' | 'xlsx', query: QuestionFilterQuery) {
  const filter: Record<string, unknown> = {};
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.category && query.category !== 'all') filter.category = query.category;
  if (query.difficulty && query.difficulty !== 'all') filter.difficulty = query.difficulty;

  const questions = await Question.find(filter).sort({ createdAt: -1 }).lean();

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Question Bank');
  sheet.columns = [
    { header: 'questionCode', key: 'questionCode', width: 18 },
    { header: 'questionText', key: 'questionText', width: 50 },
    { header: 'optionA', key: 'optionA', width: 24 },
    { header: 'optionB', key: 'optionB', width: 24 },
    { header: 'optionC', key: 'optionC', width: 24 },
    { header: 'optionD', key: 'optionD', width: 24 },
    { header: 'correctAnswer', key: 'correctAnswer', width: 15 },
    { header: 'marks', key: 'marks', width: 10 },
    { header: 'negativeMarks', key: 'negativeMarks', width: 14 },
    { header: 'category', key: 'category', width: 18 },
    { header: 'difficulty', key: 'difficulty', width: 12 },
    { header: 'status', key: 'status', width: 12 },
    { header: 'tags', key: 'tags', width: 20 },
    { header: 'explanation', key: 'explanation', width: 40 },
  ];

  for (const q of questions) {
    const optMap = new Map(q.options.map((o) => [o.key, o.text]));
    sheet.addRow({
      questionCode: q.questionCode,
      questionText: q.questionText,
      optionA: optMap.get('A') || '',
      optionB: optMap.get('B') || '',
      optionC: optMap.get('C') || '',
      optionD: optMap.get('D') || '',
      correctAnswer: q.correctAnswer,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      category: q.category,
      difficulty: q.difficulty,
      status: q.status,
      tags: (q.tags || []).join(', '),
      explanation: q.explanation || '',
    });
  }

  if (format === 'csv') {
    const buffer = await workbook.csv.writeBuffer();
    return {
      buffer: Buffer.from(buffer),
      contentType: 'text/csv; charset=utf-8',
      filename: `question-bank-${Date.now()}.csv`,
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `question-bank-${Date.now()}.xlsx`,
  };
}
