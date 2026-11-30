import { hashPassword } from './auth';
import {
  assignClassRanks,
  calculateGrade,
  computeStudentExamResult,
} from '../src/domain/academicRules';
import type {
  AcademicSession,
  Attendance,
  ClassSubjectTeacher,
  DailyTeachingLog,
  EmailDispatchLog,
  Exam,
  ExamMark,
  ExamResult,
  ExamSchedule,
  FeeInvoice,
  LeaveRequest,
  Notice,
  ParentStudent,
  SchoolClass,
  SchoolDatabase,
  Section,
  StoredUser,
  Student,
  StudentEnrollment,
  Subject,
} from '../src/domain/types';

function isoDaysAgo(daysAgo: number): string {
  const base = new Date('2026-11-29T12:00:00Z');
  base.setUTCDate(base.getUTCDate() - daysAgo);
  return base.toISOString().slice(0, 10);
}

export function createSeedDatabase(): SchoolDatabase {
  const demoPasswordHash = hashPassword('password');

  const users: StoredUser[] = [
    {
      id: 1,
      name: 'Elena Vance',
      email: 'admin@school.edu',
      phone: '+1 (555) 201-1001',
      password_hash: demoPasswordHash,
      role: 'admin',
      avatar: null,
      is_active: true,
      created_at: '2025-03-01T08:00:00Z',
    },
    {
      id: 2,
      name: 'Dr. Margaret Sterling',
      email: 'principal@school.edu',
      phone: '+1 (555) 201-1002',
      password_hash: demoPasswordHash,
      role: 'principal',
      avatar: '/src/assets/images/avatar_principal_1796009461913.jpg',
      is_active: true,
      created_at: '2025-03-01T08:00:00Z',
    },
    {
      id: 3,
      name: 'Priya Menon',
      email: 'classteacher@school.edu',
      phone: '+1 (555) 201-1003',
      password_hash: demoPasswordHash,
      role: 'teacher',
      avatar: '/src/assets/images/avatar_teacher_1796009461896.jpg',
      is_active: true,
      created_at: '2025-03-05T08:00:00Z',
    },
    {
      id: 4,
      name: 'David Brooks',
      email: 'teacher1@school.edu',
      phone: '+1 (555) 201-1004',
      password_hash: demoPasswordHash,
      role: 'teacher',
      avatar: null,
      is_active: true,
      created_at: '2025-03-05T08:00:00Z',
    },
    {
      id: 5,
      name: 'Claire Bennett',
      email: 'teacher2@school.edu',
      phone: '+1 (555) 201-1005',
      password_hash: demoPasswordHash,
      role: 'teacher',
      avatar: null,
      is_active: true,
      created_at: '2025-03-06T08:00:00Z',
    },
    {
      id: 6,
      name: 'Marcus Reid',
      email: 'staff@school.edu',
      phone: '+1 (555) 201-1006',
      password_hash: demoPasswordHash,
      role: 'staff',
      avatar: null,
      is_active: true,
      created_at: '2025-03-08T08:00:00Z',
    },
    {
      id: 7,
      name: 'Sarah Sharma',
      email: 'parent@school.edu',
      phone: '+1 (555) 304-8821',
      password_hash: demoPasswordHash,
      role: 'parent',
      avatar: '/src/assets/images/avatar_parent_1796009461899.jpg',
      is_active: true,
      created_at: '2025-03-10T08:00:00Z',
    },
    {
      id: 8,
      name: 'Daniel Carter',
      email: 'd.carter@families.edu',
      phone: '+1 (555) 304-8822',
      password_hash: demoPasswordHash,
      role: 'parent',
      avatar: null,
      is_active: true,
      created_at: '2025-03-10T08:00:00Z',
    },
    {
      id: 9,
      name: 'Mei Lin',
      email: 'm.lin@families.edu',
      phone: '+1 (555) 304-8823',
      password_hash: demoPasswordHash,
      role: 'parent',
      avatar: null,
      is_active: true,
      created_at: '2025-03-11T08:00:00Z',
    },
    {
      id: 10,
      name: 'Robert Hayes',
      email: 'r.hayes@families.edu',
      phone: '+1 (555) 304-8824',
      password_hash: demoPasswordHash,
      role: 'parent',
      avatar: null,
      is_active: true,
      created_at: '2025-03-12T08:00:00Z',
    },
    {
      id: 11,
      name: 'Fatima Al-Mansoor',
      email: 'f.almansoor@families.edu',
      phone: '+1 (555) 304-8825',
      password_hash: demoPasswordHash,
      role: 'parent',
      avatar: null,
      is_active: true,
      created_at: '2025-03-12T08:00:00Z',
    },
    {
      id: 12,
      name: 'Carlos Morales',
      email: 'c.morales@families.edu',
      phone: '+1 (555) 304-8826',
      password_hash: demoPasswordHash,
      role: 'parent',
      avatar: null,
      is_active: true,
      created_at: '2025-03-14T08:00:00Z',
    },
  ];

  const academic_sessions: AcademicSession[] = [
    {
      id: 1,
      name: '2025-2026',
      start_date: '2025-04-01',
      end_date: '2026-03-31',
      is_active: false,
      created_at: '2025-02-01T08:00:00Z',
    },
    {
      id: 2,
      name: '2026-2027',
      start_date: '2026-04-01',
      end_date: '2027-03-31',
      is_active: true,
      created_at: '2026-02-01T08:00:00Z',
    },
  ];

  const school_classes: SchoolClass[] = Array.from({ length: 10 }, (_, idx) => ({
    id: idx + 1,
    name: `Class ${idx + 1}`,
    numeric_level: idx + 1,
  }));

  const sections: Section[] = [];
  let sectionId = 1;
  for (const cls of school_classes) {
    sections.push({
      id: sectionId++,
      school_class_id: cls.id,
      name: 'A',
      room_number: `${cls.numeric_level}01`,
    });
    sections.push({
      id: sectionId++,
      school_class_id: cls.id,
      name: 'B',
      room_number: `${cls.numeric_level}02`,
    });
  }

  // Helper to get section id by class & section name:
  // Class N, Section A => (N-1)*2 + 1; Section B => (N-1)*2 + 2
  const secId = (classNum: number, sec: 'A' | 'B') =>
    (classNum - 1) * 2 + (sec === 'A' ? 1 : 2);

  const subjects: Subject[] = [
    { id: 1, name: 'Mathematics', code: 'MATH-101', type: 'theory' },
    { id: 2, name: 'Science', code: 'SCI-102', type: 'both' },
    { id: 3, name: 'English Literature', code: 'ENG-103', type: 'theory' },
    { id: 4, name: 'Social Studies', code: 'SOC-104', type: 'theory' },
    { id: 5, name: 'Computer Science', code: 'CS-105', type: 'both' },
  ];

  // Teacher allocations for Active Session (2026-2027)
  // User 3 (Priya Menon): Class Teacher of Class 5-A & Math Teacher for 3-A, 5-A, 8-B, 10-A
  // User 4 (David Brooks): Science & Computer Science Teacher (Class Teacher of 8-B)
  // User 5 (Claire Bennett): English Literature & Social Studies Teacher (Class Teacher of 3-A & 10-A)
  const class_subject_teacher: ClassSubjectTeacher[] = [];
  let allocId = 1;
  const activeClassSections: Array<[number, 'A' | 'B']> = [
    [3, 'A'],
    [5, 'A'],
    [8, 'B'],
    [10, 'A'],
  ];

  for (const [clsNum, secName] of activeClassSections) {
    const sId = secId(clsNum, secName);
    class_subject_teacher.push(
      {
        id: allocId++,
        academic_session_id: 2,
        school_class_id: clsNum,
        section_id: sId,
        subject_id: 1,
        teacher_id: 3,
        is_class_teacher: clsNum === 5 && secName === 'A',
      },
      {
        id: allocId++,
        academic_session_id: 2,
        school_class_id: clsNum,
        section_id: sId,
        subject_id: 2,
        teacher_id: 4,
        is_class_teacher: clsNum === 8 && secName === 'B',
      },
      {
        id: allocId++,
        academic_session_id: 2,
        school_class_id: clsNum,
        section_id: sId,
        subject_id: 3,
        teacher_id: 5,
        is_class_teacher: (clsNum === 3 && secName === 'A') || (clsNum === 10 && secName === 'A'),
      },
      {
        id: allocId++,
        academic_session_id: 2,
        school_class_id: clsNum,
        section_id: sId,
        subject_id: 4,
        teacher_id: 5,
        is_class_teacher: false,
      },
      {
        id: allocId++,
        academic_session_id: 2,
        school_class_id: clsNum,
        section_id: sId,
        subject_id: 5,
        teacher_id: 4,
        is_class_teacher: false,
      }
    );
  }

  interface SeedStudentSpec {
    first: string;
    last: string;
    gender: 'male' | 'female';
    dob: string;
    blood: string;
    classNum: number;
    sec: 'A' | 'B';
    parentId: number;
    rel: 'father' | 'mother' | 'guardian';
    status?: 'active' | 'left' | 'graduated';
    left_date?: string;
    leaving_reason?: string;
    tc_number?: string;
    scoreBias: number; // baseline average out of 100
  }

  const specs: SeedStudentSpec[] = [
    // Sarah Sharma's 3 children (parentId: 7)
    { first: 'Aarav', last: 'Sharma', gender: 'male', dob: '2018-04-14', blood: 'O+', classNum: 3, sec: 'A', parentId: 7, rel: 'mother', scoreBias: 89 },
    { first: 'Ananya', last: 'Sharma', gender: 'female', dob: '2016-08-22', blood: 'O+', classNum: 5, sec: 'A', parentId: 7, rel: 'mother', scoreBias: 93 },
    { first: 'Rohan', last: 'Sharma', gender: 'male', dob: '2013-01-18', blood: 'B+', classNum: 8, sec: 'B', parentId: 7, rel: 'mother', scoreBias: 84 },

    // Class 3-A additional students
    { first: 'Chloe', last: 'Carter', gender: 'female', dob: '2018-06-05', blood: 'A+', classNum: 3, sec: 'A', parentId: 8, rel: 'father', scoreBias: 86 },
    { first: 'Ethan', last: 'Lin', gender: 'male', dob: '2018-09-12', blood: 'B+', classNum: 3, sec: 'A', parentId: 9, rel: 'mother', scoreBias: 78 },
    { first: 'Zara', last: 'Al-Mansoor', gender: 'female', dob: '2018-02-28', blood: 'AB+', classNum: 3, sec: 'A', parentId: 11, rel: 'mother', scoreBias: 91 },
    { first: 'Mateo', last: 'Morales', gender: 'male', dob: '2018-11-04', blood: 'O-', classNum: 3, sec: 'A', parentId: 12, rel: 'father', scoreBias: 74 },
    { first: 'Hannah', last: 'Hayes', gender: 'female', dob: '2018-07-19', blood: 'A-', classNum: 3, sec: 'A', parentId: 10, rel: 'father', scoreBias: 82 },

    // Class 5-A additional students (Class Teacher Priya Menon's class)
    { first: 'Oliver', last: 'Carter', gender: 'male', dob: '2016-03-11', blood: 'A+', classNum: 5, sec: 'A', parentId: 8, rel: 'father', scoreBias: 88 },
    { first: 'Sophia', last: 'Lin', gender: 'female', dob: '2016-05-27', blood: 'B+', classNum: 5, sec: 'A', parentId: 9, rel: 'mother', scoreBias: 95 },
    { first: 'Liam', last: 'Hayes', gender: 'male', dob: '2016-10-08', blood: 'O+', classNum: 5, sec: 'A', parentId: 10, rel: 'father', scoreBias: 31 }, // failing case for Promotion Wizard
    { first: 'Amira', last: 'Al-Mansoor', gender: 'female', dob: '2016-01-30', blood: 'AB+', classNum: 5, sec: 'A', parentId: 11, rel: 'mother', scoreBias: 85 },
    { first: 'Lucas', last: 'Morales', gender: 'male', dob: '2016-12-02', blood: 'O+', classNum: 5, sec: 'A', parentId: 12, rel: 'father', scoreBias: 76 },
    { first: 'Grace', last: 'Kim', gender: 'female', dob: '2016-04-17', blood: 'A+', classNum: 5, sec: 'A', parentId: 9, rel: 'guardian', scoreBias: 81 },
    { first: 'Noah', last: 'Patel', gender: 'male', dob: '2016-07-23', blood: 'B-', classNum: 5, sec: 'A', parentId: 8, rel: 'guardian', scoreBias: 69 },

    // Class 8-B additional students
    { first: 'Emma', last: 'Carter', gender: 'female', dob: '2013-02-14', blood: 'A+', classNum: 8, sec: 'B', parentId: 8, rel: 'father', scoreBias: 90 },
    { first: 'Ryan', last: 'Lin', gender: 'male', dob: '2013-06-29', blood: 'B+', classNum: 8, sec: 'B', parentId: 9, rel: 'mother', scoreBias: 82 },
    { first: 'Layla', last: 'Al-Mansoor', gender: 'female', dob: '2013-09-15', blood: 'O+', classNum: 8, sec: 'B', parentId: 11, rel: 'mother', scoreBias: 87 },
    { first: 'Diego', last: 'Morales', gender: 'male', dob: '2013-04-03', blood: 'O-', classNum: 8, sec: 'B', parentId: 12, rel: 'father', scoreBias: 73 },
    { first: 'Avery', last: 'Hayes', gender: 'female', dob: '2013-11-21', blood: 'A-', classNum: 8, sec: 'B', parentId: 10, rel: 'father', scoreBias: 79 },

    // Class 10-A students (senior cohort for Graduation promotion testing)
    { first: 'Maya', last: 'Lin', gender: 'female', dob: '2011-03-19', blood: 'B+', classNum: 10, sec: 'A', parentId: 9, rel: 'mother', scoreBias: 94 },
    { first: 'Benjamin', last: 'Carter', gender: 'male', dob: '2011-05-08', blood: 'A+', classNum: 10, sec: 'A', parentId: 8, rel: 'father', scoreBias: 86 },
    { first: 'Nadia', last: 'Al-Mansoor', gender: 'female', dob: '2011-08-12', blood: 'AB+', classNum: 10, sec: 'A', parentId: 11, rel: 'mother', scoreBias: 91 },
    { first: 'Samuel', last: 'Hayes', gender: 'male', dob: '2011-10-25', blood: 'O+', classNum: 10, sec: 'A', parentId: 10, rel: 'father', scoreBias: 30 }, // failing senior case
    { first: 'Elena', last: 'Morales', gender: 'female', dob: '2011-01-16', blood: 'O+', classNum: 10, sec: 'A', parentId: 12, rel: 'father', scoreBias: 83 },
    { first: 'Caleb', last: 'Foster', gender: 'male', dob: '2011-07-04', blood: 'A-', classNum: 10, sec: 'A', parentId: 10, rel: 'guardian', scoreBias: 77 },

    // Two additional active students in Class 2-A & Class 6-B
    { first: 'Isla', last: 'Morales', gender: 'female', dob: '2019-05-14', blood: 'O+', classNum: 2, sec: 'A', parentId: 12, rel: 'father', scoreBias: 85 },
    { first: 'Owen', last: 'Hayes', gender: 'male', dob: '2015-03-22', blood: 'A+', classNum: 6, sec: 'B', parentId: 10, rel: 'father', scoreBias: 80 },

    // 2 Left-School students (with TC numbers & leaving reasons)
    {
      first: 'Julian',
      last: 'Mercer',
      gender: 'male',
      dob: '2016-06-15',
      blood: 'B+',
      classNum: 5,
      sec: 'A',
      parentId: 8,
      rel: 'guardian',
      status: 'left',
      left_date: '2026-09-18',
      leaving_reason: 'Family relocated to Boston for employment.',
      tc_number: 'TC-2026-041',
      scoreBias: 80,
    },
    {
      first: 'Clara',
      last: 'Vaughn',
      gender: 'female',
      dob: '2013-08-09',
      blood: 'O+',
      classNum: 8,
      sec: 'B',
      parentId: 11,
      rel: 'guardian',
      status: 'left',
      left_date: '2026-10-04',
      leaving_reason: 'Transferred to international boarding school.',
      tc_number: 'TC-2026-042',
      scoreBias: 88,
    },

    // 3 Graduated students (completed Class 10 in 2025-2026)
    {
      first: 'Daniela',
      last: 'Rossi',
      gender: 'female',
      dob: '2010-04-11',
      blood: 'A+',
      classNum: 10,
      sec: 'A',
      parentId: 12,
      rel: 'guardian',
      status: 'graduated',
      scoreBias: 92,
    },
    {
      first: 'Arjun',
      last: 'Kapoor',
      gender: 'male',
      dob: '2010-07-27',
      blood: 'B+',
      classNum: 10,
      sec: 'A',
      parentId: 7,
      rel: 'guardian',
      status: 'graduated',
      scoreBias: 89,
    },
    {
      first: 'Tessa',
      last: 'Whitmore',
      gender: 'female',
      dob: '2010-09-03',
      blood: 'O-',
      classNum: 10,
      sec: 'B',
      parentId: 9,
      rel: 'guardian',
      status: 'graduated',
      scoreBias: 85,
    },
  ];

  const students: Student[] = [];
  const parent_student: ParentStudent[] = [];
  const student_enrollments: StudentEnrollment[] = [];
  let enrollmentId = 1;
  let psId = 1;
  const rollCounter = new Map<string, number>();

  const nextRoll = (sessionKey: string) => {
    const val = (rollCounter.get(sessionKey) ?? 0) + 1;
    rollCounter.set(sessionKey, val);
    return String(val).padStart(2, '0');
  };

  specs.forEach((spec, idx) => {
    const id = idx + 1;
    const status = spec.status ?? 'active';
    students.push({
      id,
      admission_no: `OAK-2025-${String(100 + id)}`,
      first_name: spec.first,
      last_name: spec.last,
      dob: spec.dob,
      gender: spec.gender,
      blood_group: spec.blood,
      address: `${110 + id * 7} Maplewood Avenue, Oakridge`,
      photo: null,
      status,
      left_date: spec.left_date ?? null,
      leaving_reason: spec.leaving_reason ?? null,
      tc_number: spec.tc_number ?? null,
      created_at: '2025-03-15T09:00:00Z',
    });

    parent_student.push({
      id: psId++,
      parent_id: spec.parentId,
      student_id: id,
      relationship: spec.rel,
      is_primary_contact: true,
    });

    // Historical 2025-2026 enrollment
    if (status === 'graduated') {
      const s2025 = secId(10, spec.sec);
      student_enrollments.push({
        id: enrollmentId++,
        student_id: id,
        academic_session_id: 1,
        school_class_id: 10,
        section_id: s2025,
        roll_number: nextRoll(`1-10-${spec.sec}`),
        promotion_status: 'graduated',
        created_at: '2025-04-01T08:00:00Z',
      });
    } else {
      if (spec.classNum > 1) {
        const prevClass = spec.classNum - 1;
        student_enrollments.push({
          id: enrollmentId++,
          student_id: id,
          academic_session_id: 1,
          school_class_id: prevClass,
          section_id: secId(prevClass, spec.sec),
          roll_number: nextRoll(`1-${prevClass}-${spec.sec}`),
          promotion_status: 'promoted',
          created_at: '2025-04-01T08:00:00Z',
        });
      }
      student_enrollments.push({
        id: enrollmentId++,
        student_id: id,
        academic_session_id: 2,
        school_class_id: spec.classNum,
        section_id: secId(spec.classNum, spec.sec),
        roll_number: nextRoll(`2-${spec.classNum}-${spec.sec}`),
        promotion_status: 'studying',
        created_at: '2026-04-01T08:00:00Z',
      });
    }
  });

  // 14 days of realistic Daily Teaching Logs
  const daily_teaching_logs: DailyTeachingLog[] = [];
  let logId = 1;
  const subjectTopics: Record<number, Array<{ topic: string; cw: string; hw: string }>> = {
    1: [
      {
        topic: 'Fractions, Mixed Numbers & Equivalent Ratios',
        cw: 'Worked through visual bar models and converted improper fractions into mixed numbers on the whiteboard.',
        hw: 'Complete Workbook Chapter 6 Exercise 6.2 (Questions 1–12).',
      },
      {
        topic: 'Linear Equations in One Variable',
        cw: 'Solved multi-step balance equations and checked solutions by substitution in pairs.',
        hw: 'Practice Sheet #14 — solve odd-numbered word problems.',
      },
      {
        topic: 'Perimeter, Area & Composite Polygons',
        cw: 'Measured composite grid shapes and decomposed rectangles and triangles to find total area.',
        hw: 'Draw two composite floor plans in graph notebook and calculate area.',
      },
      {
        topic: 'Quadratic Factoring & Roots Review',
        cw: 'Reviewed splitting the middle term and verified roots using graphical intercepts.',
        hw: 'Complete Problem Set B (Questions 1–8) before Thursday.',
      },
    ],
    2: [
      {
        topic: 'Photosynthesis & Leaf Stomata Lab',
        cw: 'Examined leaf epidermis slides under compound microscopes and diagrammed chlorophyll light absorption.',
        hw: 'Label the photosynthesis flow chart and write a 5-sentence lab reflection.',
      },
      {
        topic: 'Electric Circuits: Series vs. Parallel Loads',
        cw: 'Built dual-bulb breadboard circuits to observe voltage drop and current flow across branches.',
        hw: 'Answer Review Questions 1–6 on page 142 of Science Explorer.',
      },
      {
        topic: 'States of Matter & Thermal Expansion',
        cw: 'Demonstrated bimetallic strip bending and discussed particle kinetic energy across phases.',
        hw: 'List 4 everyday engineering examples of thermal expansion.',
      },
    ],
    3: [
      {
        topic: 'Narrative Perspective & Character Motivation',
        cw: 'Close-read Chapter 7 aloud and annotated passages revealing unreliable narration.',
        hw: 'Write a 200-word journal entry from the antagonist’s point of view.',
      },
      {
        topic: 'Persuasive Essay Thesis & Evidence Structure',
        cw: 'Drafted thesis statements and peer-reviewed supporting claims using rubric checklists.',
        hw: 'Revise introductory paragraph and bring two cited sources tomorrow.',
      },
      {
        topic: 'Poetic Meter, Imagery & Metaphor Analysis',
        cw: 'Analyzed Robert Frost stanzas for extended metaphor and rhythmic cadence.',
        hw: 'Memorize the first two stanzas and underline three figurative devices.',
      },
    ],
    4: [
      {
        topic: 'Civic Institutions & Local Governance',
        cw: 'Mapped municipal council responsibilities and held a 15-minute mock budget debate.',
        hw: 'Read pages 88–93 and summarize three roles of a city council.',
      },
      {
        topic: 'Trade Routes & Early Cartography',
        cw: 'Traced maritime spice routes on outline maps and discussed monsoon navigation.',
        hw: 'Color and label the Silk Road trade hubs map worksheet.',
      },
    ],
    5: [
      {
        topic: 'Conditional Logic & Nested Loops in Python',
        cw: 'Wrote interactive number-guessing programs and traced variable states in the lab.',
        hw: 'Finish the pattern-printer loop exercise in the lab notebook.',
      },
      {
        topic: 'Relational Tables, Primary Keys & Data Integrity',
        cw: 'Designed normalized library book and borrower schemas with foreign key relationships.',
        hw: 'Sketch an ER diagram for a school sports club roster.',
      },
    ],
  };

  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const dateStr = isoDaysAgo(dayOffset);
    // Keep logs dense across active classes (especially 5-A, 3-A, 8-B, 10-A)
    for (const [clsNum, secName] of activeClassSections) {
      const sId = secId(clsNum, secName);
      // 2-3 subject entries per class per day
      const subjectSubset =
        dayOffset % 2 === 0 ? [1, 2, 3] : [1, 4, 5];
      for (const subjId of subjectSubset) {
        const bank = subjectTopics[subjId];
        let entry = bank[(dayOffset + clsNum) % bank.length];
        if (subjId === 1) {
          entry =
            clsNum <= 5
              ? bank[(dayOffset % 2) === 0 ? 0 : 2]
              : bank[(dayOffset % 2) === 0 ? 1 : 3];
        }
        const teacherId = subjId === 1 ? 3 : subjId === 2 || subjId === 5 ? 4 : 5;
        daily_teaching_logs.push({
          id: logId++,
          academic_session_id: 2,
          school_class_id: clsNum,
          section_id: sId,
          subject_id: subjId,
          teacher_id: teacherId,
          teaching_date: dateStr,
          topic_taught: entry.topic,
          classwork_summary: entry.cw,
          homework_assigned: entry.hw,
          attachment_path:
            dayOffset === 0 && subjId === 1
              ? `worksheets/class_${clsNum}${secName}_math_sheet.pdf`
              : null,
          created_at: `${dateStr}T14:30:00Z`,
        });
      }
    }
  }

  // Exams:
  // 1. Mid-Term Examination 2026 (published, approved by Principal, marksheets dispatched)
  // 2. Annual Final Examination 2026 (submitted_for_approval, ready for Principal review & publish, still editable until published)
  const exams: Exam[] = [
    {
      id: 1,
      academic_session_id: 2,
      name: 'Mid-Term Examination 2026',
      start_date: '2026-08-17',
      end_date: '2026-08-24',
      result_status: 'published',
      approved_by: 2,
      approved_at: '2026-09-02T10:15:00Z',
      created_at: '2026-07-20T09:00:00Z',
    },
    {
      id: 2,
      academic_session_id: 2,
      name: 'Annual Final Examination 2026',
      start_date: '2026-11-16',
      end_date: '2026-11-24',
      result_status: 'submitted_for_approval',
      approved_by: null,
      approved_at: null,
      created_at: '2026-10-15T09:00:00Z',
    },
  ];

  const exam_schedules: ExamSchedule[] = [];
  let schedId = 1;
  const examDateMap: Record<number, string[]> = {
    1: ['2026-08-17', '2026-08-18', '2026-08-20', '2026-08-21', '2026-08-24'],
    2: ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-23', '2026-11-24'],
  };

  for (const exam of exams) {
    for (const [clsNum, secName] of activeClassSections) {
      const sId = secId(clsNum, secName);
      subjects.forEach((subj, sIdx) => {
        exam_schedules.push({
          id: schedId++,
          exam_id: exam.id,
          school_class_id: clsNum,
          section_id: sId,
          subject_id: subj.id,
          exam_date: examDateMap[exam.id][sIdx],
          start_time: '09:00',
          end_time: '11:30',
          room_no: `Hall ${clsNum}${secName}`,
          max_marks: 100,
          pass_marks: 35,
        });
      });
    }
  }

  // Generate Marks & Results for both exams
  const exam_marks: ExamMark[] = [];
  const exam_results: ExamResult[] = [];
  const email_dispatch_logs: EmailDispatchLog[] = [];
  let markId = 1;
  let resultId = 1;
  let dispatchId = 1;

  const deterministicOffset = (studentId: number, subjectId: number, examId: number) => {
    const hash = ((studentId * 31 + subjectId * 17 + examId * 13) % 13) - 6;
    return hash;
  };

  for (const exam of exams) {
    for (const [clsNum, secName] of activeClassSections) {
      const sId = secId(clsNum, secName);
      const classSchedules = exam_schedules.filter(
        (sc) =>
          sc.exam_id === exam.id &&
          sc.school_class_id === clsNum &&
          sc.section_id === sId
      );

      // Include active students in 2026-2027 (and include left students in Mid-Term 2026 before they left!)
      const enrollments = student_enrollments.filter((enr) => {
        if (enr.academic_session_id !== 2 || enr.school_class_id !== clsNum || enr.section_id !== sId) {
          return false;
        }
        const st = students.find((s) => s.id === enr.student_id);
        if (!st) return false;
        if (exam.id === 1) return st.status === 'active' || st.status === 'left';
        return st.status === 'active';
      });

      const classResultsBuffer: ExamResult[] = [];

      for (const enr of enrollments) {
        const spec = specs[enr.student_id - 1];
        const studentMarksForExam: ExamMark[] = [];

        for (const sched of classSchedules) {
          let score = spec.scoreBias + deterministicOffset(enr.student_id, sched.subject_id, exam.id);
          if (exam.id === 2 && spec.scoreBias > 40) {
            score += 2; // slight improvement in finals
          }
          score = Math.max(18, Math.min(99, score));
          const grade = calculateGrade(score, sched.max_marks, false).grade;
          const teacherId = sched.subject_id === 1 ? 3 : sched.subject_id === 2 || sched.subject_id === 5 ? 4 : 5;

          const mark: ExamMark = {
            id: markId++,
            exam_id: exam.id,
            exam_schedule_id: sched.id,
            student_id: enr.student_id,
            subject_id: sched.subject_id,
            marks_obtained: score,
            is_absent: false,
            grade,
            teacher_remarks:
              score >= 90
                ? 'Excellent conceptual mastery'
                : score >= 75
                  ? 'Consistent effort and clear presentation'
                  : score >= 35
                    ? 'Satisfactory progress'
                    : 'Requires targeted remedial support',
            entered_by: teacherId,
            updated_at: exam.id === 1 ? '2026-08-29T15:00:00Z' : '2026-11-26T16:20:00Z',
          };
          exam_marks.push(mark);
          studentMarksForExam.push(mark);
        }

        const computed = computeStudentExamResult(
          enr.student_id,
          exam.id,
          clsNum,
          sId,
          studentMarksForExam,
          classSchedules
        );

        classResultsBuffer.push({
          ...computed,
          id: resultId++,
          class_rank: null,
          email_dispatched_at: exam.id === 1 ? '2026-09-02T10:18:00Z' : null,
          updated_at: exam.id === 1 ? '2026-09-02T10:15:00Z' : '2026-11-27T09:00:00Z',
        });
      }

      const ranked = assignClassRanks(classResultsBuffer);
      exam_results.push(...ranked);

      if (exam.id === 1) {
        for (const res of ranked) {
          const st = students.find((s) => s.id === res.student_id)!;
          const parentLinks = parent_student.filter((ps) => ps.student_id === st.id);
          for (const pl of parentLinks) {
            const parent = users.find((u) => u.id === pl.parent_id);
            if (!parent) continue;
            email_dispatch_logs.push({
              id: dispatchId++,
              exam_id: exam.id,
              student_id: st.id,
              parent_id: parent.id,
              parent_email: parent.email,
              student_name: `${st.first_name} ${st.last_name}`,
              pdf_filename: `Marksheet_${st.admission_no}_MidTerm2026.pdf`,
              status: 'dispatched',
              dispatched_at: '2026-09-02T10:18:00Z',
            });
          }
        }
      }
    }
  }

  // 10 school days of attendance for active students
  const attendances: Attendance[] = [];
  let attId = 1;
  const activeEnrollments = student_enrollments.filter((e) => {
    if (e.academic_session_id !== 2) return false;
    const st = students.find((s) => s.id === e.student_id);
    return st?.status === 'active';
  });

  for (let d = 0; d < 10; d++) {
    const dateStr = isoDaysAgo(d);
    for (const enr of activeEnrollments) {
      const marker =
        enr.school_class_id === 5 ? 3 : enr.school_class_id === 8 ? 4 : 5;
      const seedVal = (enr.student_id * 11 + d * 7) % 20;
      let status: Attendance['status'] = 'present';
      if (seedVal === 0) status = 'absent';
      else if (seedVal === 1) status = 'late';
      else if (seedVal === 2 && d > 2) status = 'excused';
      attendances.push({
        id: attId++,
        academic_session_id: 2,
        student_id: enr.student_id,
        school_class_id: enr.school_class_id,
        section_id: enr.section_id,
        attendance_date: dateStr,
        status,
        marked_by: marker,
      });
    }
  }

  const notices: Notice[] = [
    {
      id: 1,
      title: 'Annual Final Examination Result Verification Window',
      content:
        'Class teachers are requested to finalize subject mark verifications for Annual Final Examination 2026 before Principal review and automated PDF marksheet dispatch.',
      target_audience: 'teachers',
      school_class_id: null,
      published_by: 2,
      published_at: `${isoDaysAgo(1)}T09:15:00Z`,
    },
    {
      id: 2,
      title: 'Winter Science & Robotics Exhibition — Registration Open',
      content:
        'Students from Classes 3 through 10 may submit team project proposals to the Science Department by December 12. Parents are invited to the showcase gallery on December 18.',
      target_audience: 'all',
      school_class_id: null,
      published_by: 2,
      published_at: `${isoDaysAgo(2)}T11:30:00Z`,
    },
    {
      id: 3,
      title: 'Class 5-A Botanical Garden Field Study Consent',
      content:
        'Class 5-A will visit the Oakridge Conservatory next Thursday from 9:30 AM to 1:30 PM. Please ensure students wear house uniform and bring a refillable water bottle.',
      target_audience: 'parents',
      school_class_id: 5,
      published_by: 3,
      published_at: `${isoDaysAgo(3)}T14:00:00Z`,
    },
    {
      id: 4,
      title: 'Term 2 Tuition Fee Due Date Reminder',
      content:
        'Kindly settle Term 2 Tuition Fee invoices through the Accounts Office or portal receipt desk prior to December 15 to avoid late-fee surcharges.',
      target_audience: 'parents',
      school_class_id: null,
      published_by: 6,
      published_at: `${isoDaysAgo(5)}T10:00:00Z`,
    },
    {
      id: 5,
      title: 'Registrar Office Audit: Transfer Certificate Archive',
      content:
        'All Transfer Certificates (TC) issued during Session 2026-2027 must be cross-checked against historical marksheet archives before end-of-term closure.',
      target_audience: 'staff',
      school_class_id: null,
      published_by: 1,
      published_at: `${isoDaysAgo(6)}T08:45:00Z`,
    },
  ];

  const fee_invoices: FeeInvoice[] = [
    // Sarah Sharma's 3 children (IDs 1, 2, 3)
    {
      id: 1,
      student_id: 1,
      academic_session_id: 2,
      title: 'Term 1 Tuition & Lab Fee (2026-2027)',
      amount: 1450.0,
      due_date: '2026-06-15',
      status: 'paid',
      paid_at: '2026-06-08T11:20:00Z',
      receipt_no: 'RCP-2026-1041',
    },
    {
      id: 2,
      student_id: 1,
      academic_session_id: 2,
      title: 'Term 2 Tuition & Activity Fee (2026-2027)',
      amount: 1450.0,
      due_date: '2026-12-15',
      status: 'unpaid',
      paid_at: null,
      receipt_no: null,
    },
    {
      id: 3,
      student_id: 2,
      academic_session_id: 2,
      title: 'Term 1 Tuition & STEM Fee (2026-2027)',
      amount: 1620.0,
      due_date: '2026-06-15',
      status: 'paid',
      paid_at: '2026-06-08T11:22:00Z',
      receipt_no: 'RCP-2026-1042',
    },
    {
      id: 4,
      student_id: 2,
      academic_session_id: 2,
      title: 'Term 2 Tuition & Field Study Fee (2026-2027)',
      amount: 1680.0,
      due_date: '2026-12-15',
      status: 'unpaid',
      paid_at: null,
      receipt_no: null,
    },
    {
      id: 5,
      student_id: 3,
      academic_session_id: 2,
      title: 'Term 1 Senior Tuition & Computing Fee',
      amount: 1850.0,
      due_date: '2026-06-15',
      status: 'paid',
      paid_at: '2026-06-10T09:10:00Z',
      receipt_no: 'RCP-2026-1048',
    },
    {
      id: 6,
      student_id: 3,
      academic_session_id: 2,
      title: 'Annual Examination & Lab Consumables Fee',
      amount: 320.0,
      due_date: '2026-11-10',
      status: 'overdue',
      paid_at: null,
      receipt_no: null,
    },
    // Other students
    {
      id: 7,
      student_id: 9,
      academic_session_id: 2,
      title: 'Term 1 Tuition & STEM Fee (2026-2027)',
      amount: 1620.0,
      due_date: '2026-06-15',
      status: 'paid',
      paid_at: '2026-06-12T10:05:00Z',
      receipt_no: 'RCP-2026-1053',
    },
    {
      id: 8,
      student_id: 10,
      academic_session_id: 2,
      title: 'Term 2 Tuition Fee (2026-2027)',
      amount: 1620.0,
      due_date: '2026-12-15',
      status: 'unpaid',
      paid_at: null,
      receipt_no: null,
    },
    {
      id: 9,
      student_id: 11,
      academic_session_id: 2,
      title: 'Term 1 Tuition Fee (2026-2027)',
      amount: 1620.0,
      due_date: '2026-10-30',
      status: 'overdue',
      paid_at: null,
      receipt_no: null,
    },
    {
      id: 10,
      student_id: 21,
      academic_session_id: 2,
      title: 'Senior Board Examination Registration Fee',
      amount: 450.0,
      due_date: '2026-10-15',
      status: 'paid',
      paid_at: '2026-10-11T14:40:00Z',
      receipt_no: 'RCP-2026-1102',
    },
    {
      id: 11,
      student_id: 22,
      academic_session_id: 2,
      title: 'Term 2 Senior Tuition Fee (2026-2027)',
      amount: 1950.0,
      due_date: '2026-12-15',
      status: 'unpaid',
      paid_at: null,
      receipt_no: null,
    },
  ];

  const leave_requests: LeaveRequest[] = [
    {
      id: 1,
      student_id: 2, // Ananya Sharma (Class 5-A)
      parent_id: 7,
      from_date: '2026-12-03',
      to_date: '2026-12-04',
      reason: 'Scheduled dental orthodontic appointment and recovery day.',
      status: 'pending',
      reviewed_by: null,
      created_at: `${isoDaysAgo(1)}T16:10:00Z`,
    },
    {
      id: 2,
      student_id: 9, // Oliver Carter (Class 5-A)
      parent_id: 8,
      from_date: '2026-12-07',
      to_date: '2026-12-08',
      reason: 'Attending regional youth chess tournament representing Oakridge.',
      status: 'pending',
      reviewed_by: null,
      created_at: `${isoDaysAgo(2)}T09:40:00Z`,
    },
    {
      id: 3,
      student_id: 1, // Aarav Sharma (Class 3-A)
      parent_id: 7,
      from_date: '2026-11-12',
      to_date: '2026-11-12',
      reason: 'Mild seasonal fever; doctor advised one day of home rest.',
      status: 'approved',
      reviewed_by: 5,
      created_at: `${isoDaysAgo(18)}T07:55:00Z`,
    },
    {
      id: 4,
      student_id: 16, // Emma Carter (Class 8-B)
      parent_id: 8,
      from_date: '2026-12-10',
      to_date: '2026-12-11',
      reason: 'Out-of-state family wedding.',
      status: 'pending',
      reviewed_by: null,
      created_at: `${isoDaysAgo(1)}T11:25:00Z`,
    },
  ];

  return {
    users,
    academic_sessions,
    school_classes,
    sections,
    subjects,
    class_subject_teacher,
    students,
    parent_student,
    student_enrollments,
    daily_teaching_logs,
    exams,
    exam_schedules,
    exam_marks,
    exam_results,
    attendances,
    notices,
    fee_invoices,
    leave_requests,
    email_dispatch_logs,
  };
}
