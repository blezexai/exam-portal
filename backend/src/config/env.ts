import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

function requireSecret(name: string, devFallback: string): string {
  const val = process.env[name];
  if (val && val.length >= 16) {
    return val;
  }
  if (isProd) {
    throw new Error(`Missing or weak required production environment variable: ${name}`);
  }
  return devFallback;
}

export const env = {
  nodeEnv,
  isProd,
  isTest: nodeEnv === 'test',
  port: Number(process.env.BACKEND_PORT || process.env.PORT || 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/exam_platform',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  jwtSecret: requireSecret('JWT_SECRET', 'dev-only-jwt-secret-key-change-in-prod-12345'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  attemptTokenSecret: requireSecret('ATTEMPT_TOKEN_SECRET', 'dev-only-attempt-secret-key-change-in-prod-67890'),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProd,
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
  email: {
    enabled: process.env.EMAIL_ENABLED === 'true',
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'Assessment Portal <no-reply@example.com>',
  },
};
