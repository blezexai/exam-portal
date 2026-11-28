import { User } from '../models/User';
import { AppError } from '../utils/AppError';
import { hashPassword, signAuthToken, verifyPassword } from '../utils/crypto';
import { recordAuditLog } from './auditService';

export async function loginUser(email: string, password: string, ipAddress?: string) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'active') {
    throw new AppError('Your account is currently inactive or suspended.', 403, 'ACCOUNT_INACTIVE');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken({
    sub: String(user._id),
    email: user.email,
    role: user.role,
    name: user.name,
  });

  if (user.role === 'admin') {
    await recordAuditLog({
      adminId: String(user._id),
      adminEmail: user.email,
      action: 'ADMIN_LOGIN',
      entityType: 'auth',
      entityId: String(user._id),
      description: `Admin ${user.email} logged in`,
      ipAddress,
    });
  }

  return {
    token,
    user: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      studentIdCode: user.studentIdCode,
      institution: user.institution,
    },
  };
}

export async function registerStudentAccount(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
  studentIdCode?: string;
  institution?: string;
}) {
  const normalizedEmail = input.email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (existing && existing.passwordHash) {
    throw new AppError('An account with this email already exists. Please sign in.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);

  let user;
  if (existing) {
    // Upgrade public-exam student record to a full student account
    existing.name = input.name;
    existing.phone = input.phone;
    existing.passwordHash = passwordHash;
    if (input.studentIdCode) existing.studentIdCode = input.studentIdCode;
    if (input.institution) existing.institution = input.institution;
    user = await existing.save();
  } else {
    user = await User.create({
      name: input.name,
      email: normalizedEmail,
      phone: input.phone,
      passwordHash,
      role: 'student',
      studentIdCode: input.studentIdCode,
      institution: input.institution,
      status: 'active',
    });
  }

  const token = signAuthToken({
    sub: String(user._id),
    email: user.email,
    role: user.role,
    name: user.name,
  });

  return {
    token,
    user: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      studentIdCode: user.studentIdCode,
      institution: user.institution,
    },
  };
}

export async function getCurrentUser(userId: string) {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new AppError('User not found.', 404, 'NOT_FOUND');
  }
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    studentIdCode: user.studentIdCode,
    institution: user.institution,
    status: user.status,
  };
}
