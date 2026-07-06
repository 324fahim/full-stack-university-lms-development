import {
  pgTable,
  text,
  varchar,
  integer,
  boolean,
  timestamp,
  decimal,
  jsonb,
  pgEnum,
  uuid,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// Enums
export const userRoleEnum = pgEnum("user_role", ["admin", "teacher", "student"]);
export const courseStatusEnum = pgEnum("course_status", ["active", "inactive", "archived"]);
export const assignmentStatusEnum = pgEnum("assignment_status", ["pending", "submitted", "graded", "late", "rejected"]);
export const quizStatusEnum = pgEnum("quiz_status", ["draft", "published", "closed"]);
export const questionTypeEnum = pgEnum("question_type", ["mcq", "true_false", "short_answer"]);
export const notificationTypeEnum = pgEnum("notification_type", [
  "assignment_created",
  "assignment_deadline",
  "assignment_graded",
  "quiz_available",
  "quiz_result",
  "announcement",
  "enrollment",
  "feedback",
]);
export const attendanceStatusEnum = pgEnum("attendance_status", ["present", "absent", "late", "excused"]);
export const noteTypeEnum = pgEnum("note_type", ["pdf", "word", "powerpoint", "video", "image", "other"]);
export const submissionStatusEnum = pgEnum("submission_status", ["pending", "approved", "rejected"]);

// Users table
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  password: text("password").notNull(),
  role: userRoleEnum("role").notNull().default("student"),
  firstName: varchar("first_name", { length: 100 }).notNull(),
  lastName: varchar("last_name", { length: 100 }).notNull(),
  avatar: text("avatar"),
  phone: varchar("phone", { length: 20 }),
  bio: text("bio"),
  isActive: boolean("is_active").notNull().default(true),
  resetToken: text("reset_token"),
  resetTokenExpiry: timestamp("reset_token_expiry"),
  lastLogin: timestamp("last_login"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("users_email_idx").on(t.email),
  index("users_role_idx").on(t.role),
]);

// Departments table
export const departments = pgTable("departments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 200 }).notNull().unique(),
  code: varchar("code", { length: 20 }).notNull().unique(),
  description: text("description"),
  headId: uuid("head_id").references(() => users.id, { onDelete: "set null" }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Teacher profiles
export const teachers = pgTable("teachers", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }).unique(),
  departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
  employeeId: varchar("employee_id", { length: 50 }).unique(),
  qualification: varchar("qualification", { length: 200 }),
  specialization: text("specialization"),
  officeHours: text("office_hours"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("teachers_user_id_idx").on(t.userId),
  index("teachers_department_id_idx").on(t.departmentId),
]);

// Student profiles
export const students = pgTable("students", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }).unique(),
  departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
  studentId: varchar("student_id", { length: 50 }).unique(),
  semester: integer("semester").default(1),
  batch: varchar("batch", { length: 20 }),
  gpa: decimal("gpa", { precision: 3, scale: 2 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("students_user_id_idx").on(t.userId),
  index("students_department_id_idx").on(t.departmentId),
]);

// Courses table
export const courses = pgTable("courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 300 }).notNull(),
  code: varchar("code", { length: 30 }).notNull().unique(),
  description: text("description"),
  departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
  teacherId: uuid("teacher_id").references(() => teachers.id, { onDelete: "set null" }),
  credits: integer("credits").default(3),
  semester: integer("semester"),
  status: courseStatusEnum("status").notNull().default("active"),
  thumbnail: text("thumbnail"),
  syllabus: text("syllabus"),
  maxStudents: integer("max_students").default(50),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("courses_teacher_id_idx").on(t.teacherId),
  index("courses_department_id_idx").on(t.departmentId),
  index("courses_status_idx").on(t.status),
]);

// Enrollments table
export const enrollments = pgTable("enrollments", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  enrolledAt: timestamp("enrolled_at").notNull().defaultNow(),
  grade: varchar("grade", { length: 5 }),
  totalMarks: decimal("total_marks", { precision: 6, scale: 2 }),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("enrollments_course_id_idx").on(t.courseId),
  index("enrollments_student_id_idx").on(t.studentId),
]);

// Assignments table
export const assignments = pgTable("assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull(),
  description: text("description"),
  instructions: text("instructions"),
  totalMarks: decimal("total_marks", { precision: 6, scale: 2 }).notNull().default("100"),
  passingMarks: decimal("passing_marks", { precision: 6, scale: 2 }).default("50"),
  dueDate: timestamp("due_date").notNull(),
  allowLateSubmission: boolean("allow_late_submission").notNull().default(false),
  attachments: jsonb("attachments").$type<Array<{ name: string; url: string; type: string; size: number }>>().default([]),
  isPublished: boolean("is_published").notNull().default(true),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("assignments_course_id_idx").on(t.courseId),
  index("assignments_due_date_idx").on(t.dueDate),
]);

// Assignment Submissions table
export const assignmentSubmissions = pgTable("assignment_submissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  assignmentId: uuid("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  submittedFiles: jsonb("submitted_files").$type<Array<{ name: string; url: string; type: string; size: number }>>().default([]),
  status: submissionStatusEnum("status").notNull().default("pending"),
  assignmentStatus: assignmentStatusEnum("assignment_status").notNull().default("submitted"),
  marks: decimal("marks", { precision: 6, scale: 2 }),
  feedback: text("feedback"),
  comments: text("comments"),
  isLate: boolean("is_late").notNull().default(false),
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
  gradedAt: timestamp("graded_at"),
  gradedBy: uuid("graded_by").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("submissions_assignment_id_idx").on(t.assignmentId),
  index("submissions_student_id_idx").on(t.studentId),
]);

// Quizzes table
export const quizzes = pgTable("quizzes", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull(),
  description: text("description"),
  instructions: text("instructions"),
  totalMarks: decimal("total_marks", { precision: 6, scale: 2 }).notNull().default("100"),
  passingMarks: decimal("passing_marks", { precision: 6, scale: 2 }).default("50"),
  timeLimit: integer("time_limit"), // in minutes
  status: quizStatusEnum("status").notNull().default("draft"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  negativeMarking: boolean("negative_marking").notNull().default(false),
  negativeMarkValue: decimal("negative_mark_value", { precision: 4, scale: 2 }).default("0"),
  randomizeQuestions: boolean("randomize_questions").notNull().default(false),
  showResults: boolean("show_results").notNull().default(true),
  maxAttempts: integer("max_attempts").default(1),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("quizzes_course_id_idx").on(t.courseId),
  index("quizzes_status_idx").on(t.status),
]);

// Questions table
export const questions = pgTable("questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  quizId: uuid("quiz_id").notNull().references(() => quizzes.id, { onDelete: "cascade" }),
  type: questionTypeEnum("type").notNull().default("mcq"),
  questionText: text("question_text").notNull(),
  options: jsonb("options").$type<Array<{ id: string; text: string; isCorrect: boolean }>>(),
  correctAnswer: text("correct_answer"),
  marks: decimal("marks", { precision: 5, scale: 2 }).notNull().default("1"),
  explanation: text("explanation"),
  orderIndex: integer("order_index").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("questions_quiz_id_idx").on(t.quizId),
]);

// Quiz Attempts table
export const quizAttempts = pgTable("quiz_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  quizId: uuid("quiz_id").notNull().references(() => quizzes.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  answers: jsonb("answers").$type<Record<string, string | string[]>>().default({}),
  score: decimal("score", { precision: 6, scale: 2 }),
  totalMarks: decimal("total_marks", { precision: 6, scale: 2 }),
  isPassed: boolean("is_passed"),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  submittedAt: timestamp("submitted_at"),
  timeSpent: integer("time_spent"), // in seconds
  isCompleted: boolean("is_completed").notNull().default(false),
  attemptNumber: integer("attempt_number").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("quiz_attempts_quiz_id_idx").on(t.quizId),
  index("quiz_attempts_student_id_idx").on(t.studentId),
]);

// Notes table
export const notes = pgTable("notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 300 }).notNull(),
  description: text("description"),
  fileUrl: text("file_url").notNull(),
  fileName: varchar("file_name", { length: 300 }).notNull(),
  fileType: noteTypeEnum("file_type").notNull().default("pdf"),
  fileSize: integer("file_size"),
  mimeType: varchar("mime_type", { length: 100 }),
  isPublished: boolean("is_published").notNull().default(true),
  downloadCount: integer("download_count").notNull().default(0),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("notes_course_id_idx").on(t.courseId),
]);

// Announcements table
export const announcements = pgTable("announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: varchar("title", { length: 300 }).notNull(),
  content: text("content").notNull(),
  courseId: uuid("course_id").references(() => courses.id, { onDelete: "cascade" }),
  authorId: uuid("author_id").notNull().references(() => users.id),
  isPinned: boolean("is_pinned").notNull().default(false),
  isGlobal: boolean("is_global").notNull().default(false),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("announcements_course_id_idx").on(t.courseId),
  index("announcements_author_id_idx").on(t.authorId),
]);

// Attendance table
export const attendance = pgTable("attendance", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  date: timestamp("date").notNull(),
  status: attendanceStatusEnum("status").notNull().default("present"),
  remarks: text("remarks"),
  markedBy: uuid("marked_by").references(() => users.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("attendance_course_id_idx").on(t.courseId),
  index("attendance_student_id_idx").on(t.studentId),
  index("attendance_date_idx").on(t.date),
]);

// Notifications table
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: notificationTypeEnum("type").notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  message: text("message").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>(),
  isRead: boolean("is_read").notNull().default(false),
  link: text("link"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("notifications_user_id_idx").on(t.userId),
  index("notifications_is_read_idx").on(t.isRead),
]);

// Grades table
export const grades = pgTable("grades", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  assignmentMarks: decimal("assignment_marks", { precision: 6, scale: 2 }).default("0"),
  quizMarks: decimal("quiz_marks", { precision: 6, scale: 2 }).default("0"),
  attendanceMarks: decimal("attendance_marks", { precision: 6, scale: 2 }).default("0"),
  totalMarks: decimal("total_marks", { precision: 6, scale: 2 }).default("0"),
  grade: varchar("grade", { length: 5 }),
  gpa: decimal("gpa", { precision: 3, scale: 2 }),
  remarks: text("remarks"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
  index("grades_student_id_idx").on(t.studentId),
  index("grades_course_id_idx").on(t.courseId),
]);

// Bookmarks table (student bookmarking notes)
export const bookmarks = pgTable("bookmarks", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => students.id, { onDelete: "cascade" }),
  noteId: uuid("note_id").notNull().references(() => notes.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("bookmarks_student_id_idx").on(t.studentId),
  index("bookmarks_note_id_idx").on(t.noteId),
]);

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  teacher: one(teachers, { fields: [users.id], references: [teachers.userId] }),
  student: one(students, { fields: [users.id], references: [students.userId] }),
  notifications: many(notifications),
  announcements: many(announcements),
}));

export const departmentsRelations = relations(departments, ({ one, many }) => ({
  head: one(users, { fields: [departments.headId], references: [users.id] }),
  teachers: many(teachers),
  students: many(students),
  courses: many(courses),
}));

export const teachersRelations = relations(teachers, ({ one, many }) => ({
  user: one(users, { fields: [teachers.userId], references: [users.id] }),
  department: one(departments, { fields: [teachers.departmentId], references: [departments.id] }),
  courses: many(courses),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  user: one(users, { fields: [students.userId], references: [users.id] }),
  department: one(departments, { fields: [students.departmentId], references: [departments.id] }),
  enrollments: many(enrollments),
  submissions: many(assignmentSubmissions),
  quizAttempts: many(quizAttempts),
  attendance: many(attendance),
  grades: many(grades),
  bookmarks: many(bookmarks),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  department: one(departments, { fields: [courses.departmentId], references: [departments.id] }),
  teacher: one(teachers, { fields: [courses.teacherId], references: [teachers.id] }),
  enrollments: many(enrollments),
  assignments: many(assignments),
  quizzes: many(quizzes),
  notes: many(notes),
  announcements: many(announcements),
  attendance: many(attendance),
  grades: many(grades),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  course: one(courses, { fields: [enrollments.courseId], references: [courses.id] }),
  student: one(students, { fields: [enrollments.studentId], references: [students.id] }),
}));

export const assignmentsRelations = relations(assignments, ({ one, many }) => ({
  course: one(courses, { fields: [assignments.courseId], references: [courses.id] }),
  creator: one(users, { fields: [assignments.createdBy], references: [users.id] }),
  submissions: many(assignmentSubmissions),
}));

export const assignmentSubmissionsRelations = relations(assignmentSubmissions, ({ one }) => ({
  assignment: one(assignments, { fields: [assignmentSubmissions.assignmentId], references: [assignments.id] }),
  student: one(students, { fields: [assignmentSubmissions.studentId], references: [students.id] }),
  grader: one(users, { fields: [assignmentSubmissions.gradedBy], references: [users.id] }),
}));

export const quizzesRelations = relations(quizzes, ({ one, many }) => ({
  course: one(courses, { fields: [quizzes.courseId], references: [courses.id] }),
  creator: one(users, { fields: [quizzes.createdBy], references: [users.id] }),
  questions: many(questions),
  attempts: many(quizAttempts),
}));

export const questionsRelations = relations(questions, ({ one }) => ({
  quiz: one(quizzes, { fields: [questions.quizId], references: [quizzes.id] }),
}));

export const quizAttemptsRelations = relations(quizAttempts, ({ one }) => ({
  quiz: one(quizzes, { fields: [quizAttempts.quizId], references: [quizzes.id] }),
  student: one(students, { fields: [quizAttempts.studentId], references: [students.id] }),
}));

export const notesRelations = relations(notes, ({ one, many }) => ({
  course: one(courses, { fields: [notes.courseId], references: [courses.id] }),
  creator: one(users, { fields: [notes.createdBy], references: [users.id] }),
  bookmarks: many(bookmarks),
}));

export const announcementsRelations = relations(announcements, ({ one }) => ({
  course: one(courses, { fields: [announcements.courseId], references: [courses.id] }),
  author: one(users, { fields: [announcements.authorId], references: [users.id] }),
}));

export const attendanceRelations = relations(attendance, ({ one }) => ({
  course: one(courses, { fields: [attendance.courseId], references: [courses.id] }),
  student: one(students, { fields: [attendance.studentId], references: [students.id] }),
  marker: one(users, { fields: [attendance.markedBy], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));

export const gradesRelations = relations(grades, ({ one }) => ({
  student: one(students, { fields: [grades.studentId], references: [students.id] }),
  course: one(courses, { fields: [grades.courseId], references: [courses.id] }),
}));

export const bookmarksRelations = relations(bookmarks, ({ one }) => ({
  student: one(students, { fields: [bookmarks.studentId], references: [students.id] }),
  note: one(notes, { fields: [bookmarks.noteId], references: [notes.id] }),
}));
