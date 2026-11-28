# Production Deployment & Operations Guide

## 1. Required Environment Variables

### Backend (`backend/.env`)
| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Yes | HTTP port (e.g. `5000`) |
| `MONGODB_URI` | Yes | Production MongoDB / MongoDB Atlas connection string |
| `USE_IN_MEMORY_DB` | No | Must be `false` in production |
| `JWT_SECRET` | Yes | Cryptographically random secret (>= 32 chars) |
| `JWT_EXPIRES_IN` | No | Token lifetime (default `12h`) |
| `ATTEMPT_TOKEN_SECRET` | Yes | Separate random secret (>= 32 chars) for registration tokens |
| `COOKIE_SECURE` | Yes | Set to `true` behind HTTPS |
| `FRONTEND_ORIGIN` | Yes | Comma-separated allowed frontend origin(s), e.g. `https://exams.example.com` |
| `EMAIL_ENABLED` | No | `true` to enable SMTP result notifications |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Optional | SMTP credentials when `EMAIL_ENABLED=true` |

### Frontend (`frontend/.env.local`)
| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Yes | Public backend API base URL (e.g. `https://api.exams.example.com/api`) |

---

## 2. Creating the Initial Administrator Account

Never use development seed data in production. Create the first production administrator using the dedicated CLI script:

```bash
cd backend
ADMIN_EMAIL="admin@yourdomain.com" ADMIN_PASSWORD="StrongUniquePassword!2026" ADMIN_NAME="Lead Admin" npm run create-admin
```

---

## 3. Production Build & Start

```bash
# Typecheck & build backend + Next.js production bundle
npm run build

# Start both services (or deploy backend and frontend separately)
npm start
```

Verify service health at `GET /api/health` (returns HTTP 200 `{ "success": true, "status": "ok", "database": "connected" }`).

---

## 4. Security & Database Backup Considerations

- **HTTPS Termination**: Always terminate TLS in front of the Express API and Next.js server so `HttpOnly; Secure` cookies cannot be intercepted.
- **Database Backups**: Schedule automated daily `mongodump` or MongoDB Atlas continuous snapshots with point-in-time recovery. Retain snapshots before major exam windows.
- **Indexes**: Mongoose creates required indexes automatically on startup (`email`, `exam.slug`, `exam.status`, `question.textHash`, unique `{ examId, studentId, attemptNumber }`, unique `Result.attemptId`, and `AuditLog.timestamp`).
- **Secrets Management**: Never commit `.env` files to Git. Inject secrets via your cloud provider's secret manager.
