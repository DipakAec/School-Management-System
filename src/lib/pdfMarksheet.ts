import { jsPDF } from 'jspdf';
import type {
  AcademicSession,
  Exam,
  ExamMark,
  ExamResult,
  ExamSchedule,
  SchoolClass,
  Section,
  Student,
  StudentEnrollment,
  Subject,
} from '../domain/types';
import { formatDate } from '../domain/academicRules';

export interface MarksheetPdfInput {
  student: Student;
  enrollment?: StudentEnrollment;
  schoolClass?: SchoolClass;
  section?: Section;
  session?: AcademicSession;
  exam: Exam;
  result: ExamResult;
  marks: ExamMark[];
  schedules: ExamSchedule[];
  subjects: Subject[];
  attendancePercentage: number;
  principalName: string;
  classTeacherName: string;
}

export function downloadOfficialMarksheetPdf(input: MarksheetPdfInput): string {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  let y = 44;

  // Outer institutional frame
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(1);
  doc.rect(28, 28, pageWidth - 56, 786);

  // Header band
  doc.setFillColor(30, 41, 59);
  doc.rect(28, 28, pageWidth - 56, 84, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('OAKRIDGE ACADEMY', margin, y + 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('OFFICIAL STATEMENT OF ACADEMIC MARKS  ·  EST. 1928', margin, y + 40);
  doc.text(
    `Academic Session: ${input.session?.name ?? '2026-2027'}   |   ${input.exam.name}`,
    margin,
    y + 56
  );

  y = 136;

  // Student particulars block
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, pageWidth - margin * 2, 74, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  const fullName = `${input.student.first_name} ${input.student.last_name}`;
  doc.text(`Student Name: ${fullName}`, margin + 14, y + 22);
  doc.text(`Admission No: ${input.student.admission_no}`, pageWidth / 2 + 12, y + 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Class & Section: ${input.schoolClass?.name ?? '—'} — Section ${input.section?.name ?? '—'}`,
    margin + 14,
    y + 42
  );
  doc.text(`Roll Number: ${input.enrollment?.roll_number ?? '—'}`, pageWidth / 2 + 12, y + 42);
  doc.text(`Date of Birth: ${formatDate(input.student.dob)}`, margin + 14, y + 60);
  doc.text(
    `Attendance: ${input.attendancePercentage.toFixed(1)}%`,
    pageWidth / 2 + 12,
    y + 60
  );

  y += 96;

  // Subject marks table header
  const colX = [margin, margin + 74, margin + 236, margin + 294, margin + 350, margin + 414, margin + 458];
  doc.setFillColor(79, 70, 229);
  doc.rect(margin, y, pageWidth - margin * 2, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Code', colX[0] + 8, y + 17);
  doc.text('Subject', colX[1], y + 17);
  doc.text('Max', colX[2], y + 17);
  doc.text('Pass', colX[3], y + 17);
  doc.text('Obtained', colX[4], y + 17);
  doc.text('Grade', colX[5], y + 17);
  doc.text('Status', colX[6], y + 17);

  y += 26;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  const subjectMap = new Map(input.subjects.map((s) => [s.id, s]));
  input.schedules.forEach((sched, idx) => {
    const subj = subjectMap.get(sched.subject_id);
    const mark = input.marks.find(
      (m) => m.exam_schedule_id === sched.id || m.subject_id === sched.subject_id
    );
    const rowBg = idx % 2 === 1 ? 248 : 255;
    doc.setFillColor(rowBg, rowBg === 255 ? 255 : 250, rowBg === 255 ? 255 : 252);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, pageWidth - margin * 2, 26, 'FD');

    const obtainedText = mark?.is_absent ? 'AB' : String(mark?.marks_obtained ?? 0);
    const passed = mark && !mark.is_absent && mark.marks_obtained >= sched.pass_marks;

    doc.setTextColor(71, 85, 105);
    doc.text(subj?.code ?? '—', colX[0] + 8, y + 17);
    doc.setTextColor(15, 23, 42);
    doc.text(subj?.name ?? 'Subject', colX[1], y + 17);
    doc.text(String(sched.max_marks), colX[2], y + 17);
    doc.text(String(sched.pass_marks), colX[3], y + 17);
    doc.setFont('helvetica', 'bold');
    doc.text(obtainedText, colX[4], y + 17);
    doc.text(mark?.grade ?? '—', colX[5], y + 17);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(passed ? 22 : 220, passed ? 163 : 38, passed ? 74 : 38);
    doc.text(passed ? 'Pass' : 'Fail', colX[6], y + 17);
    y += 26;
  });

  // Totals row
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, pageWidth - margin * 2, 28, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('CONSOLIDATED TOTAL', colX[0] + 8, y + 18);
  doc.text(String(input.result.total_max_marks), colX[2], y + 18);
  doc.text(String(input.result.total_obtained_marks), colX[4], y + 18);
  doc.text(input.result.overall_grade, colX[5], y + 18);
  doc.text(input.result.result_status.toUpperCase(), colX[6], y + 18);

  y += 50;

  // Summary metrics bar
  const boxW = (pageWidth - margin * 2 - 24) / 3;
  const stats = [
    { label: 'Percentage', value: `${input.result.percentage.toFixed(2)}%` },
    { label: 'Overall Grade', value: input.result.overall_grade },
    {
      label: 'Class Rank',
      value: input.result.class_rank ? `#${input.result.class_rank}` : 'Unranked',
    },
  ];
  stats.forEach((st, i) => {
    const bx = margin + i * (boxW + 12);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(bx, y, boxW, 54, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(st.label, bx + 12, y + 19);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(15, 23, 42);
    doc.text(st.value, bx + 12, y + 41);
  });

  y += 82;

  // Grading scale legend
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text('Institutional Grading Scale', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'A+ (90–100%)  ·  A (80–89%)  ·  B+ (70–79%)  ·  B (60–69%)  ·  C (50–59%)  ·  D (35–49%)  ·  F (<35%)  ·  AB (Absent)',
    margin,
    y + 15
  );

  // Signatures
  const sigY = 710;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, sigY, margin + 170, sigY);
  doc.line(pageWidth - margin - 170, sigY, pageWidth - margin, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(input.classTeacherName, margin, sigY + 16);
  doc.text(input.principalName, pageWidth - margin - 170, sigY + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Class Teacher', margin, sigY + 30);
  doc.text('Principal, Oakridge Academy', pageWidth - margin - 170, sigY + 30);

  doc.setFontSize(8);
  doc.text(
    `Issued electronically via Oakridge Academic ERP  ·  Approved: ${formatDate(input.exam.approved_at)}`,
    margin,
    792
  );

  const examSlug = input.exam.name.replace(/[^a-zA-Z0-9]+/g, '_');
  const filename = `Marksheet_${input.student.admission_no}_${examSlug}.pdf`;
  doc.save(filename);
  return filename;
}
