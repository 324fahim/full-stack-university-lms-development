import { NextRequest } from "next/server";
import { db } from "@/db";
import {
  users,
  departments,
  teachers,
  students,
  courses,
  enrollments,
  assignments,
  notes,
  announcements,
  quizzes,
  questions,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-response";

export async function POST(_req: NextRequest) {
  try {
    // Clear existing data
    await db.delete(questions);
    await db.delete(quizzes);
    await db.delete(notes);
    await db.delete(assignments);
    await db.delete(enrollments);
    await db.delete(courses);
    await db.delete(teachers);
    await db.delete(students);
    await db.delete(departments);
    await db.delete(users);

    const hashedPassword = await hashPassword("password123");

    // Create admin
    const [admin] = await db
      .insert(users)
      .values({
        email: "admin@university.edu",
        password: hashedPassword,
        role: "admin",
        firstName: "System",
        lastName: "Admin",
        phone: "+1-555-0100",
        bio: "University system administrator",
      })
      .returning();

    // Create departments
    const deptData = [
      { name: "Computer Science", code: "CS", description: "Department of Computer Science and Engineering" },
      { name: "Software Engineering", code: "SE", description: "Department of Software Engineering" },
      { name: "Artificial Intelligence", code: "AI", description: "Department of Artificial Intelligence and ML" },
      { name: "Cyber Security", code: "CSEC", description: "Department of Cyber Security" },
      { name: "Information Technology", code: "IT", description: "Department of Information Technology" },
    ];

    const createdDepts = await db.insert(departments).values(deptData).returning();

    // Create teachers
    const teacherData = [
      { email: "dr.smith@university.edu", firstName: "Dr. John", lastName: "Smith", qualification: "PhD Computer Science", specialization: "Algorithms & Data Structures" },
      { email: "prof.johnson@university.edu", firstName: "Prof. Emily", lastName: "Johnson", qualification: "PhD Software Engineering", specialization: "Web Development & Cloud Computing" },
      { email: "dr.williams@university.edu", firstName: "Dr. Michael", lastName: "Williams", qualification: "PhD Artificial Intelligence", specialization: "Machine Learning & Neural Networks" },
      { email: "prof.brown@university.edu", firstName: "Prof. Sarah", lastName: "Brown", qualification: "MSc Cyber Security", specialization: "Network Security & Cryptography" },
      { email: "dr.davis@university.edu", firstName: "Dr. Robert", lastName: "Davis", qualification: "PhD Information Systems", specialization: "Database Systems & Cloud Architecture" },
    ];

    const createdTeachers = [];
    for (let i = 0; i < teacherData.length; i++) {
      const td = teacherData[i];
      const [teacherUser] = await db
        .insert(users)
        .values({
          email: td.email,
          password: hashedPassword,
          role: "teacher",
          firstName: td.firstName,
          lastName: td.lastName,
          bio: `${td.qualification} specializing in ${td.specialization}`,
        })
        .returning();

      const [teacher] = await db
        .insert(teachers)
        .values({
          userId: teacherUser.id,
          departmentId: createdDepts[i % createdDepts.length].id,
          employeeId: `EMP2024${String(i + 1).padStart(4, "0")}`,
          qualification: td.qualification,
          specialization: td.specialization,
          officeHours: "Mon, Wed, Fri: 2:00 PM - 4:00 PM",
        })
        .returning();

      createdTeachers.push({ user: teacherUser, profile: teacher });
    }

    // Create students
    const studentData = [
      { email: "alice.johnson@student.edu", firstName: "Alice", lastName: "Johnson", batch: "2022", semester: 5 },
      { email: "bob.smith@student.edu", firstName: "Bob", lastName: "Smith", batch: "2022", semester: 5 },
      { email: "carol.white@student.edu", firstName: "Carol", lastName: "White", batch: "2023", semester: 3 },
      { email: "david.brown@student.edu", firstName: "David", lastName: "Brown", batch: "2023", semester: 3 },
      { email: "emma.davis@student.edu", firstName: "Emma", lastName: "Davis", batch: "2022", semester: 5 },
      { email: "frank.wilson@student.edu", firstName: "Frank", lastName: "Wilson", batch: "2024", semester: 1 },
      { email: "grace.taylor@student.edu", firstName: "Grace", lastName: "Taylor", batch: "2023", semester: 3 },
      { email: "henry.anderson@student.edu", firstName: "Henry", lastName: "Anderson", batch: "2022", semester: 5 },
    ];

    const createdStudents = [];
    for (let i = 0; i < studentData.length; i++) {
      const sd = studentData[i];
      const [studentUser] = await db
        .insert(users)
        .values({
          email: sd.email,
          password: hashedPassword,
          role: "student",
          firstName: sd.firstName,
          lastName: sd.lastName,
        })
        .returning();

      const [student] = await db
        .insert(students)
        .values({
          userId: studentUser.id,
          departmentId: createdDepts[i % createdDepts.length].id,
          studentId: `STU2024${String(i + 1).padStart(4, "0")}`,
          semester: sd.semester,
          batch: sd.batch,
        })
        .returning();

      createdStudents.push({ user: studentUser, profile: student });
    }

    // Create courses
    const courseData = [
      { name: "Data Structures & Algorithms", code: "CS301", description: "Fundamental data structures and algorithms", credits: 4, semester: 3 },
      { name: "Web Development with React", code: "SE401", description: "Modern web development using React and TypeScript", credits: 3, semester: 4 },
      { name: "Machine Learning Fundamentals", code: "AI301", description: "Introduction to machine learning concepts", credits: 4, semester: 5 },
      { name: "Network Security", code: "CSEC201", description: "Computer network security principles", credits: 3, semester: 3 },
      { name: "Database Management Systems", code: "IT301", description: "Relational and NoSQL database systems", credits: 3, semester: 3 },
      { name: "Operating Systems", code: "CS201", description: "Operating system concepts and design", credits: 4, semester: 4 },
    ];

    const createdCourses = [];
    for (let i = 0; i < courseData.length; i++) {
      const cd = courseData[i];
      const [course] = await db
        .insert(courses)
        .values({
          name: cd.name,
          code: cd.code,
          description: cd.description,
          credits: cd.credits,
          semester: cd.semester,
          departmentId: createdDepts[i % createdDepts.length].id,
          teacherId: createdTeachers[i % createdTeachers.length].profile.id,
          maxStudents: 30,
          startDate: new Date("2024-01-15"),
          endDate: new Date("2024-05-30"),
        })
        .returning();
      createdCourses.push(course);
    }

    // Enroll students in courses
    for (const student of createdStudents) {
      const coursesToEnroll = createdCourses.slice(0, 3);
      for (const course of coursesToEnroll) {
        await db.insert(enrollments).values({
          courseId: course.id,
          studentId: student.profile.id,
        });
      }
    }

    // Create assignments
    for (const course of createdCourses.slice(0, 3)) {
      await db.insert(assignments).values([
        {
          courseId: course.id,
          title: `Assignment 1: Introduction to ${course.name}`,
          description: "Complete the introductory exercises",
          instructions: "Submit a PDF report with your solutions. Show all work.",
          totalMarks: "100",
          passingMarks: "60",
          dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
          allowLateSubmission: false,
          isPublished: true,
          createdBy: admin.id,
        },
        {
          courseId: course.id,
          title: `Assignment 2: Advanced ${course.name} Concepts`,
          description: "Build upon what you learned in Assignment 1",
          instructions: "Submit your code and a 2-page report explaining your approach.",
          totalMarks: "100",
          passingMarks: "60",
          dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
          allowLateSubmission: true,
          isPublished: true,
          createdBy: admin.id,
        },
      ]);
    }

    // Create notes
    for (const course of createdCourses.slice(0, 3)) {
      await db.insert(notes).values([
        {
          courseId: course.id,
          title: `Lecture 1: Introduction to ${course.name}`,
          description: "First lecture notes covering the fundamentals",
          fileUrl: "/uploads/sample-lecture.pdf",
          fileName: "Lecture1_Introduction.pdf",
          fileType: "pdf",
          fileSize: 2048576,
          mimeType: "application/pdf",
          isPublished: true,
          createdBy: admin.id,
        },
        {
          courseId: course.id,
          title: `Lecture 2: Core Concepts`,
          description: "Deep dive into the core concepts",
          fileUrl: "/uploads/sample-slides.pdf",
          fileName: "Lecture2_CoreConcepts.pdf",
          fileType: "pdf",
          fileSize: 3145728,
          mimeType: "application/pdf",
          isPublished: true,
          createdBy: admin.id,
        },
      ]);
    }

    // Create announcements
    await db.insert(announcements).values([
      {
        title: "Welcome to the New Semester!",
        content: "Welcome to the Spring 2024 semester. We are excited to have you all here. Please check your course schedules and make sure you are enrolled in the right courses.",
        isGlobal: true,
        isPinned: true,
        authorId: admin.id,
      },
      {
        title: "System Maintenance Notice",
        content: "The LMS will be undergoing scheduled maintenance on Sunday from 2:00 AM to 6:00 AM. Please save your work before this time.",
        isGlobal: true,
        isPinned: false,
        authorId: admin.id,
      },
    ]);

    // Create a sample quiz for the first course
    const [quiz] = await db.insert(quizzes).values({
      courseId: createdCourses[0].id,
      title: "Week 1 Quiz: Fundamentals",
      description: "Test your understanding of the fundamental concepts covered in Week 1",
      totalMarks: "20",
      passingMarks: "12",
      timeLimit: 30,
      status: "published",
      negativeMarking: false,
      randomizeQuestions: false,
      showResults: true,
      maxAttempts: 2,
      createdBy: admin.id,
    }).returning();

    await db.insert(questions).values([
      {
        quizId: quiz.id,
        type: "mcq",
        questionText: "What is the time complexity of binary search?",
        options: [
          { id: "a", text: "O(n)", isCorrect: false },
          { id: "b", text: "O(log n)", isCorrect: true },
          { id: "c", text: "O(n²)", isCorrect: false },
          { id: "d", text: "O(1)", isCorrect: false },
        ],
        marks: "5",
        explanation: "Binary search repeatedly divides the search space in half, giving O(log n) complexity.",
        orderIndex: 0,
      },
      {
        quizId: quiz.id,
        type: "true_false",
        questionText: "A stack follows FIFO (First In, First Out) principle.",
        options: [
          { id: "true", text: "True", isCorrect: false },
          { id: "false", text: "False", isCorrect: true },
        ],
        marks: "5",
        explanation: "A stack follows LIFO (Last In, First Out). A queue follows FIFO.",
        orderIndex: 1,
      },
      {
        quizId: quiz.id,
        type: "mcq",
        questionText: "Which data structure uses nodes with pointers to next and previous elements?",
        options: [
          { id: "a", text: "Array", isCorrect: false },
          { id: "b", text: "Stack", isCorrect: false },
          { id: "c", text: "Doubly Linked List", isCorrect: true },
          { id: "d", text: "Queue", isCorrect: false },
        ],
        marks: "5",
        explanation: "A doubly linked list has nodes with both 'next' and 'prev' pointers.",
        orderIndex: 2,
      },
      {
        quizId: quiz.id,
        type: "short_answer",
        questionText: "Briefly explain what recursion is and give one example.",
        correctAnswer: "Recursion is when a function calls itself",
        marks: "5",
        orderIndex: 3,
      },
    ]);

    return successResponse(
      {
        admin: { email: "admin@university.edu", password: "password123" },
        teachers: teacherData.map((t) => ({ email: t.email, password: "password123" })),
        students: studentData.map((s) => ({ email: s.email, password: "password123" })),
        summary: {
          departments: createdDepts.length,
          teachers: createdTeachers.length,
          students: createdStudents.length,
          courses: createdCourses.length,
        },
      },
      "Database seeded successfully"
    );
  } catch (error) {
    console.error("Seed error:", error);
    return errorResponse(`Seeding failed: ${error instanceof Error ? error.message : "Unknown error"}`, 500);
  }
}
