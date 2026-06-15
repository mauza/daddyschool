import type { RecordModel } from "pocketbase";

export type Role = "student" | "teacher" | "admin";

export interface UserRecord extends RecordModel {
  email: string;
  name: string;
  role: Role;
  school: string;
  active: boolean;
  verified: boolean;
}

export interface Curriculum extends RecordModel {
  key: string;
  name: string;
  description: string;
}

export interface School extends RecordModel {
  key: string;
  name: string;
  description: string;
  curriculum: string;
  active: boolean;
  // join_code/teacher_code are hidden server-side; fetch them from the admin-only
  // /api/school-codes route (see SchoolCodes), never from the schools records API.
}

// Returned by GET /api/school-codes (admins only).
export interface SchoolCodes {
  id: string;
  name: string;
  join_code: string;
  teacher_code: string;
  active: boolean;
}

export interface Subject extends RecordModel {
  key: string;
  name: string;
  color: string;
  icon: string;
  sort: number;
  curriculum: string;
}

export interface Lesson extends RecordModel {
  key: string;
  title: string;
  body: string;
  sort: number;
  published: boolean;
  curriculum: string;
  subject: string;
  attachments: string[];
}

export interface Assignment extends RecordModel {
  key: string;
  title: string;
  instructions: string;
  due_date: string;
  published: boolean;
  curriculum: string;
  lesson: string;
  subject: string;
  attachments: string[];
}

export interface Quiz extends RecordModel {
  key: string;
  title: string;
  description: string;
  pass_threshold: number;
  questions_per_attempt: number;
  published: boolean;
  curriculum: string;
  lesson: string;
}

export type QuestionType =
  | "multiple_choice"
  | "multi_select"
  | "true_false"
  | "short_answer";

export interface Question extends RecordModel {
  key: string;
  quiz: string;
  prompt: string;
  type: QuestionType;
  choices: string[];
  points: number;
  explanation: string;
  sort: number;
  // correct_answer is intentionally never sent to students.
}

export interface QuestionResult {
  correct: boolean;
  points: number;
  max: number;
  explanation: string;
}

export interface QuizAttempt extends RecordModel {
  quiz: string;
  student: string;
  answers: {
    submitted?: Record<string, unknown>;
    results?: Record<string, QuestionResult>;
  };
  score: number;
  max_score: number;
  passed: boolean;
  started_at: string;
  completed_at: string;
}

export interface Submission extends RecordModel {
  assignment: string;
  student: string;
  content: string;
  status: "submitted" | "graded";
  grade: string;
  feedback: string;
  submitted_at: string;
  attachments: string[];
}

export type ProgressStatus = "not_started" | "in_progress" | "completed";

export interface LessonProgress extends RecordModel {
  student: string;
  lesson: string;
  status: ProgressStatus;
  completed_at: string;
}
