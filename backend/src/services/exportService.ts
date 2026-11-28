import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { Result } from '../models/Result';
import { recordAuditLog } from './auditService';

export async function exportResultsWorkbook(
  format: 'csv' | 'xlsx',
  filters: {
    examId?: string;
    passed?: string;
    grade?: string;
    startDate?: string;
    endDate?: string;
  },
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const query: Record<string, unknown> = {};
  if (filters.examId && filters.examId !== 'all' && mongoose.isValidObjectId(filters.examId)) {
    query.examId = new mongoose.Types.ObjectId(filters.examId);
  }
  if (filters.passed === 'true' || filters.passed === 'passed') query.passed = true;
  if (filters.passed === 'false' || filters.passed === 'failed') query.passed = false;
  if (filters.grade && filters.grade !== 'all') query.grade = filters.grade;
  if (filters.startDate || filters.endDate) {
    const range: Record<string, Date> = {};
    if (filters.startDate) range.$gte = new Date(filters.startDate);
    if (filters.endDate) range.$lte = new Date(filters.endDate);
    query.submittedAt = range;
  }

  const results = await Result.find(query)
    .sort({ submittedAt: -1 })
    .populate('studentId', 'name email phone studentIdCode institution')
    .populate('examId', 'title category')
    .select('-questionBreakdown -accessTokenHash')
    .lean();

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Examination Results');
  sheet.columns = [
    { header: 'Result ID', key: 'resultCode', width: 20 },
    { header: 'Student Name', key: 'studentName', width: 24 },
    { header: 'Student Email', key: 'studentEmail', width: 28 },
    { header: 'Student ID', key: 'studentIdCode', width: 16 },
    { header: 'Exam Name', key: 'examName', width: 30 },
    { header: 'Score Obtained', key: 'marksObtained', width: 14 },
    { header: 'Total Marks', key: 'totalMarks', width: 12 },
    { header: 'Percentage (%)', key: 'percentage', width: 14 },
    { header: 'Grade', key: 'grade', width: 18 },
    { header: 'Status', key: 'status', width: 18 },
    { header: 'Correct', key: 'correctCount', width: 10 },
    { header: 'Incorrect', key: 'incorrectCount', width: 10 },
    { header: 'Unanswered', key: 'unansweredCount', width: 12 },
    { header: 'Time Taken (sec)', key: 'timeTakenSeconds', width: 16 },
    { header: 'Submitted At', key: 'submittedAt', width: 24 },
  ];

  for (const r of results) {
    const student = r.studentId as unknown as {
      name?: string;
      email?: string;
      studentIdCode?: string;
    };
    const exam = r.examId as unknown as { title?: string };
    sheet.addRow({
      resultCode: r.resultCode,
      studentName: student?.name || '',
      studentEmail: student?.email || '',
      studentIdCode: student?.studentIdCode || '',
      examName: exam?.title || '',
      marksObtained: r.marksObtained,
      totalMarks: r.totalMarks,
      percentage: r.percentage,
      grade: r.grade,
      status: r.passed ? 'Passed' : 'Needs Improvement',
      correctCount: r.correctCount,
      incorrectCount: r.incorrectCount,
      unansweredCount: r.unansweredCount,
      timeTakenSeconds: r.timeTakenSeconds,
      submittedAt: new Date(r.submittedAt).toISOString(),
    });
  }

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXPORT_RESULTS',
    entityType: 'export',
    description: `Exported ${results.length} exam results as ${format.toUpperCase()}`,
    newValues: filters,
    ipAddress,
  });

  if (format === 'csv') {
    const buffer = await workbook.csv.writeBuffer();
    return {
      buffer: Buffer.from(buffer),
      contentType: 'text/csv; charset=utf-8',
      filename: `exam-results-${Date.now()}.csv`,
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `exam-results-${Date.now()}.xlsx`,
  };
}
