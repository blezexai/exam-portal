# AssessPro — Online Examination & Assessment Platform

A production-ready, full-stack **Online Examination & Assessment Platform** built with **Next.js (TypeScript + SCSS Modules)**, **Node.js + Express.js (TypeScript)**, and **MongoDB + Mongoose**.

> **Note:** This platform is strictly an assessment & examination platform. It does not generate or display course-completion certificates.

---

## Core Features

### Student Portal
- **Public Examination Landing Page (`/`)**: Displays published, active examinations with duration, marks, question count, passing score, eligibility, and instructions preview.
- **Candidate Registration (`/exams/[examId]`)**: Dynamic registration with field validation, configurable required fields (`Student ID`, `Institution`, custom fields), duplicate-attempt enforcement, and privacy notice consent.
- **Examination Instructions (`/exams/[examId]/instructions`)**: Rules, negative marking info, connectivity/timer warnings, and mandatory acknowledgment gate.
- **Interactive Examination Engine (`/attempt/[attemptId]`)**:
  - Server-controlled countdown timer (cannot be reset by browser refresh)
  - 5-state Question Palette (`Not Visited`, `Unanswered`, `Answered`, `Marked for Review`, `Answered & Marked`) with mobile drawer support
  - Autosave per answer/navigation, keyboard navigation (`ArrowLeft`/`ArrowRight`, `1-4`), and automatic session recovery on refresh
  - Confirmation modal & idempotent submission + automatic submission on timer expiry
- **Thank You / Result Page (`/results/[resultId]`)**: Server-evaluated score, percentage, configurable grade, pass/fail status, question counts, time taken, and print/PDF summary (without exposing answer keys).
- **Result Lookup (`/results/lookup`) & Student History (`/student/results`)**.

### Administrator Console (`/admin`)
- **Analytics Dashboard (`/admin`)**: Real-time KPI cards, participation over time, score distribution, grade distribution, pass/fail breakdown, exam comparison, hardest/easiest questions, and date/exam filters.
- **Exam Management (`/admin/exams`)**: Create, edit, duplicate, schedule, publish, close, preview, and configure manual or randomized question selection with full rules.
- **Question Bank (`/admin/questions`)**: Full MCQ CRUD, duplicate detection warnings, draft/published/archived lifecycle, bulk actions, CSV/Excel import & export.
- **Student Management (`/admin/students`)**: Search, filter, sort, pagination, profile editing, attempt history, and CSV/Excel export.
- **Results Management (`/admin/results`)**: Filterable results table, question-wise inspection, CSV/Excel export, and manual score adjustments with mandatory reason & audit trail.
- **Question Performance Analytics (`/admin/analytics`)**: Accuracy %, skip %, average time spent, and option response distribution per question.
- **Activity Audit Logs (`/admin/audit-logs`)**: Read-only audit trail for all sensitive admin actions.
- **Settings & Grading Scale (`/admin/settings`)**: Percentage-based grading scale configuration (gap/overlap validated), exam defaults, and security options.

---

## Quick Start (Development)

### 1. Install Dependencies
```bash
npm install
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in both `backend/` and `frontend/`:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```
If you do not have a local MongoDB daemon running during development, you can set `USE_IN_MEMORY_DB=true` in `backend/.env` (development only).

### 3. Seed Development Data (Development Only)
```bash
npm run seed
```
This seeds 44 MCQ questions, 2 sample exams, 5 sample students with evaluated results, and a development admin account (printed in console output).

### 4. Start Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:5000/api`
- Health Check: `http://localhost:5000/api/health`

### 5. Run Tests
```bash
npm test
```
