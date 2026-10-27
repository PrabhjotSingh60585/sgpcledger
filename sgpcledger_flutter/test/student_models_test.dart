import 'package:flutter_test/flutter_test.dart';
import 'package:sgpc_student_portal/core/app_localization.dart';
import 'package:sgpc_student_portal/models/student.dart';
import 'package:sgpc_student_portal/models/fee_record.dart';
import 'package:sgpc_student_portal/models/attendance.dart';
import 'package:sgpc_student_portal/models/academic.dart';

void main() {
  group('SGPC Student Domain Models', () {
    test('Student model serializes and deserializes accurately', () {
      final json = {
        'id': 'stu_test_01',
        'name': 'Bikramjit Singh',
        'admissionNo': 'SGPC-2026-991',
        'className': 'Class 12',
        'section': 'Non-Medical',
        'rollNo': '21',
        'branchId': 'branch_asr',
        'branchName': 'Guru Ram Das Public School',
        'branchCode': 'GRDPS-ASR',
        'fatherName': 'S. Daljit Singh',
        'status': 'Active',
        'studentAccessCode': '8M4K2P9Q',
      };

      final student = Student.fromJson(json);

      expect(student.id, 'stu_test_01');
      expect(student.name, 'Bikramjit Singh');
      expect(student.admissionNo, 'SGPC-2026-991');
      expect(student.className, 'Class 12');
      expect(student.section, 'Non-Medical');
      expect(student.studentAccessCode, '8M4K2P9Q');
      expect(student.branchName, 'Guru Ram Das Public School');

      final serialized = student.toJson();
      expect(serialized['id'], 'stu_test_01');
      expect(serialized['name'], 'Bikramjit Singh');
    });

    test('FeeLedgerSummary calculates net due, paid amount, and outstanding balance', () {
      const heads = [
        FeeHead(headId: 'tui', headName: 'Tuition Fee', dueAmount: 15000, paidAmount: 10000),
        FeeHead(headId: 'ann', headName: 'Annual Charges', dueAmount: 5000, paidAmount: 5000),
      ];

      const ledger = FeeLedgerSummary(
        totalAnnualFee: 20000.0,
        totalPaid: 15000.0,
        discount: 1000.0,
        fine: 200.0,
        heads: heads,
        receipts: [],
      );

      // Net due = 20000 - 1000 + 200 = 19200
      expect(ledger.netFeeDue, 19200.0);
      // Outstanding balance = 19200 - 15000 = 4200
      expect(ledger.outstandingBalance, 4200.0);
      expect(ledger.isFullyPaid, false);
      expect(heads.first.pendingAmount, 5000.0);
      expect(heads.last.pendingAmount, 0.0);
    });

    test('AttendanceStats computes accurate percentages and threshold logic', () {
      const statsGood = AttendanceStats(
        totalWorkingDays: 20,
        daysPresent: 18,
        daysAbsent: 2,
        daysLate: 0,
      );

      expect(statsGood.percentage, 90.0);
      expect(statsGood.isSafeAttendance, true);

      const statsWarning = AttendanceStats(
        totalWorkingDays: 20,
        daysPresent: 12,
        daysAbsent: 8,
        daysLate: 0,
      );

      expect(statsWarning.percentage, 60.0);
      expect(statsWarning.isSafeAttendance, false);
    });

    test('ExamReportCard aggregates subject marks, calculates percentage and assigns grade', () {
      const report = ExamReportCard(
        id: 'term_1',
        examName: 'Mid Term Exams',
        term: 'Term 1',
        subjects: [
          SubjectMark(subject: 'Math', maxMarks: 100, marksObtained: 95, grade: 'A+'),
          SubjectMark(subject: 'Science', maxMarks: 100, marksObtained: 85, grade: 'A'),
        ],
      );

      expect(report.totalMaxMarks, 200.0);
      expect(report.totalObtainedMarks, 180.0);
      expect(report.percentage, 90.0);
      expect(report.overallGrade, 'A+');
    });

    test('AppLocalization provides complete bilingual English and Punjabi mappings', () {
      final loc = AppLocalization();
      expect(loc.isPunjabi, false);
      expect(loc['nav_home'], 'Home');
      expect(loc['nav_fees'], 'Fees');
      expect(loc['btn_pay_now'], 'Pay Now');

      loc.setLanguage(AppLanguage.punjabi);
      expect(loc.isPunjabi, true);
      expect(loc['nav_home'], 'ਮੁੱਖ ਪੰਨਾ');
      expect(loc['nav_fees'], 'ਫੀਸਾਂ');
      expect(loc['btn_pay_now'], 'ਫੀਸ ਭਰੋ');
    });
  });
}
