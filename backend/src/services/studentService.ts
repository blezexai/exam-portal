import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { ExamAttempt } from '../models/ExamAttempt';
import { Result } from '../models/Result';
import { AppError } from '../utils/AppError';
import { buildPaginationMeta, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './auditService';
import { round2 } from './gradingService';

export async function listAdminStudents(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 20, 100);
  const filter: Record<string, unknown> = { role: 'student' };

  if (query.status && query.status !== 'all') {
    filter.status = String(query.status);
  }
  if (typeof query.search === 'string' && query.search.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
      { phone: { $regex: escaped, $options: 'i' } },
      { studentIdCode: { $regex: escaped, $options: 'i' } },
      { institution: { $regex: escaped, $options: 'i' } },
    ];
  }

  const allowedSort: Record<string, string> = {
    createdAt: 'createdAt',
    name: 'name',
    email: 'email',
  };
  const sortField = allowedSort[String(query.sortBy || 'createdAt')] || 'createdAt';
  const sortDir = query.sortOrder === 'asc' ? 1 : -1;

  const [students, total] = await Promise.all([
    User.find(filter)
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit)
      .select('-passwordHash')
      .lean(),
    User.countDocuments(filter),
  ]);

  const studentIds = students.map((s) => s._id);

  const [attemptAgg, latestResults] = await Promise.all([
    ExamAttempt.aggregate([
      { $match: { studentId: { $in: studentIds } } },
      { $group: { _id: '$studentId', count: { $sum: 1 } } },
    ]),
    Result.aggregate([
      { $match: { studentId: { $in: studentIds } } },
      { $sort: { submittedAt: -1 } },
      {
        $group: {
          _id: '$studentId',
          latestMarks: { $first: '$marksObtained' },
          latestTotal: { $first: '$totalMarks' },
          latestPct: { $first: '$percentage' },
          latestGrade: { $first: '$grade' },
        },
      },
    ]),
  ]);

  const attemptMap = new Map(attemptAgg.map((a) => [String(a._id), a.count]));
  const resultMap = new Map(latestResults.map((r) => [String(r._id), r]));

  const items = students.map((s) => {
    const latest = resultMap.get(String(s._id));
    return {
      id: String(s._id),
      studentIdCode: s.studentIdCode || '-',
      name: s.name,
      email: s.email,
      phone: s.phone,
      institution: s.institution || '-',
      status: s.status,
      createdAt: s.createdAt,
      examsAttempted: attemptMap.get(String(s._id)) || 0,
      latestScore: latest ? `${latest.latestMarks}/${latest.latestTotal} (${latest.latestPct}%)` : '-',
      latestGrade: latest?.latestGrade || '-',
    };
  });

  return {
    items,
    meta: buildPaginationMeta(page, limit, total),
  };
}

export async function getAdminStudentDetail(studentId: string) {
  if (!mongoose.isValidObjectId(studentId)) {
    throw new AppError('Invalid student ID.', 400, 'INVALID_ID');
  }

  const student = await User.findOne({ _id: studentId, role: 'student' }).select('-passwordHash').lean();
  if (!student) {
    throw new AppError('Student not found.', 404, 'STUDENT_NOT_FOUND');
  }

  const [attempts, results] = await Promise.all([
    ExamAttempt.find({ studentId: student._id })
      .sort({ startedAt: -1 })
      .populate('examId', 'title category durationMinutes')
      .lean(),
    Result.find({ studentId: student._id })
      .sort({ submittedAt: -1 })
      .populate('examId', 'title category')
      .select('-questionBreakdown -accessTokenHash')
      .lean(),
  ]);

  const averageScore =
    results.length > 0
      ? round2(results.reduce((sum, r) => sum + r.percentage, 0) / results.length)
      : 0;
  const bestScore =
    results.length > 0 ? Math.max(...results.map((r) => r.percentage)) : 0;

  return {
    student,
    stats: {
      totalAttempts: attempts.length,
      completedExams: results.length,
      averagePercentage: averageScore,
      bestPercentage: bestScore,
    },
    attempts,
    results,
  };
}

export async function updateAdminStudent(
  studentId: string,
  updates: Partial<{
    name: string;
    email: string;
    phone: string;
    studentIdCode: string;
    institution: string;
    status: 'active' | 'inactive' | 'suspended';
  }>,
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const student = await User.findOne({ _id: studentId, role: 'student' });
  if (!student) {
    throw new AppError('Student not found.', 404, 'STUDENT_NOT_FOUND');
  }

  const prev = {
    name: student.name,
    email: student.email,
    phone: student.phone,
    studentIdCode: student.studentIdCode,
    institution: student.institution,
    status: student.status,
  };

  if (updates.name !== undefined) student.name = updates.name;
  if (updates.email !== undefined) student.email = updates.email.toLowerCase();
  if (updates.phone !== undefined) student.phone = updates.phone;
  if (updates.studentIdCode !== undefined) student.studentIdCode = updates.studentIdCode;
  if (updates.institution !== undefined) student.institution = updates.institution;
  if (updates.status !== undefined) student.status = updates.status;

  await student.save();

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'STUDENT_UPDATED',
    entityType: 'student',
    entityId: String(student._id),
    description: `Updated student profile for ${student.email}`,
    previousValues: prev,
    newValues: updates,
    ipAddress,
  });

  return student;
}

export async function exportStudentsWorkbook(
  format: 'csv' | 'xlsx',
  admin: { id: string; email: string },
  ipAddress?: string
) {
  const students = await User.find({ role: 'student' }).sort({ createdAt: -1 }).lean();

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Students');
  sheet.columns = [
    { header: 'Student ID', key: 'studentIdCode', width: 16 },
    { header: 'Full Name', key: 'name', width: 26 },
    { header: 'Email', key: 'email', width: 30 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'Institution', key: 'institution', width: 26 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Registered Date', key: 'createdAt', width: 22 },
  ];

  for (const s of students) {
    sheet.addRow({
      studentIdCode: s.studentIdCode || '',
      name: s.name,
      email: s.email,
      phone: s.phone,
      institution: s.institution || '',
      status: s.status,
      createdAt: new Date(s.createdAt).toISOString(),
    });
  }

  await recordAuditLog({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'EXPORT_STUDENTS',
    entityType: 'export',
    description: `Exported ${students.length} student records (${format.toUpperCase()})`,
    ipAddress,
  });

  if (format === 'csv') {
    const buffer = await workbook.csv.writeBuffer();
    return {
      buffer: Buffer.from(buffer),
      contentType: 'text/csv; charset=utf-8',
      filename: `students-${Date.now()}.csv`,
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `students-${Date.now()}.xlsx`,
  };
}
