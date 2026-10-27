/// Homework assignment assigned by subject teachers
class Homework {
  final String id;
  final String subject;
  final String title;
  final String instructions;
  final String assignedDate;
  final String dueDate;
  final String status; // 'pending', 'submitted', 'graded'
  final String? attachmentUrl;
  final String? submissionUrl;
  final String? submissionText;
  final String? teacherFeedback;
  final double? marksObtained;
  final double? maxMarks;

  const Homework({
    required this.id,
    required this.subject,
    required this.title,
    this.instructions = '',
    required this.assignedDate,
    required this.dueDate,
    this.status = 'pending',
    this.attachmentUrl,
    this.submissionUrl,
    this.submissionText,
    this.teacherFeedback,
    this.marksObtained,
    this.maxMarks,
  });

  bool get isOverdue {
    final due = DateTime.tryParse(dueDate);
    if (due == null) return false;
    return DateTime.now().isAfter(due) && status == 'pending';
  }

  factory Homework.fromJson(Map<String, dynamic> json, {String? id}) {
    return Homework(
      id: id ?? json['id']?.toString() ?? '',
      subject: json['subject']?.toString() ?? 'General',
      title: json['title']?.toString() ?? 'Assignment',
      instructions: json['instructions']?.toString() ?? json['description']?.toString() ?? '',
      assignedDate: json['assignedDate']?.toString() ?? (json['createdAt'] != null ? json['createdAt'].toString().substring(0, 10) : ''),
      dueDate: json['dueDate']?.toString() ?? '',
      status: json['status']?.toString() ?? 'pending',
      attachmentUrl: json['attachmentUrl']?.toString(),
      submissionUrl: json['submissionUrl']?.toString(),
      submissionText: json['submissionText']?.toString(),
      teacherFeedback: json['teacherFeedback']?.toString() ?? json['remarks']?.toString(),
      marksObtained: json['marksObtained'] != null ? (json['marksObtained'] as num).toDouble() : null,
      maxMarks: json['maxMarks'] != null ? (json['maxMarks'] as num).toDouble() : null,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'subject': subject,
    'title': title,
    'instructions': instructions,
    'assignedDate': assignedDate,
    'dueDate': dueDate,
    'status': status,
    'attachmentUrl': attachmentUrl,
    'submissionUrl': submissionUrl,
    'submissionText': submissionText,
    'teacherFeedback': teacherFeedback,
    'marksObtained': marksObtained,
    'maxMarks': maxMarks,
  };
}

/// Class timetable schedule period
class TimetableSlot {
  final int dayIndex; // 1 = Monday, 6 = Saturday
  final int periodNumber;
  final String startTime;
  final String endTime;
  final String subject;
  final String teacher;
  final String room;

  const TimetableSlot({
    required this.dayIndex,
    required this.periodNumber,
    required this.startTime,
    required this.endTime,
    required this.subject,
    this.teacher = '',
    this.room = '',
  });

  factory TimetableSlot.fromJson(Map<String, dynamic> json) {
    return TimetableSlot(
      dayIndex: json['dayIndex'] ?? 1,
      periodNumber: json['periodNumber'] ?? 1,
      startTime: json['startTime']?.toString() ?? '09:00 AM',
      endTime: json['endTime']?.toString() ?? '09:45 AM',
      subject: json['subject']?.toString() ?? 'General',
      teacher: json['teacher']?.toString() ?? '',
      room: json['room']?.toString() ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
    'dayIndex': dayIndex,
    'periodNumber': periodNumber,
    'startTime': startTime,
    'endTime': endTime,
    'subject': subject,
    'teacher': teacher,
    'room': room,
  };
}

/// Single subject result in an examination
class SubjectMark {
  final String subject;
  final double maxMarks;
  final double marksObtained;
  final String grade;

  const SubjectMark({
    required this.subject,
    required this.maxMarks,
    required this.marksObtained,
    required this.grade,
  });

  factory SubjectMark.fromJson(Map<String, dynamic> json) {
    return SubjectMark(
      subject: json['subject']?.toString() ?? '',
      maxMarks: (json['maxMarks'] ?? 100).toDouble(),
      marksObtained: (json['marksObtained'] ?? 0).toDouble(),
      grade: json['grade']?.toString() ?? 'A',
    );
  }

  Map<String, dynamic> toJson() => {
    'subject': subject,
    'maxMarks': maxMarks,
    'marksObtained': marksObtained,
    'grade': grade,
  };
}

/// Official Examination Report Card
class ExamReportCard {
  final String id;
  final String examName;
  final String term;
  final String academicYear;
  final List<SubjectMark> subjects;
  final String teacherRemarks;
  final bool isPublished;

  const ExamReportCard({
    required this.id,
    required this.examName,
    required this.term,
    this.academicYear = '2026-27',
    required this.subjects,
    this.teacherRemarks = '',
    this.isPublished = true,
  });

  double get totalMaxMarks => subjects.fold(0.0, (acc, s) => acc + s.maxMarks);
  double get totalObtainedMarks => subjects.fold(0.0, (acc, s) => acc + s.marksObtained);
  double get percentage => totalMaxMarks > 0 ? (totalObtainedMarks / totalMaxMarks * 100) : 0.0;

  String get overallGrade {
    if (percentage >= 90) return 'A+';
    if (percentage >= 80) return 'A';
    if (percentage >= 70) return 'B+';
    if (percentage >= 60) return 'B';
    if (percentage >= 50) return 'C';
    if (percentage >= 40) return 'D';
    return 'F';
  }

  factory ExamReportCard.fromJson(Map<String, dynamic> json, {String? id}) {
    final subsRaw = json['subjects'] ?? [];
    final List<SubjectMark> subs = [];
    if (subsRaw is List) {
      for (final s in subsRaw) {
        if (s is Map<String, dynamic>) {
          subs.add(SubjectMark.fromJson(s));
        }
      }
    }
    return ExamReportCard(
      id: id ?? json['id']?.toString() ?? '',
      examName: json['examName']?.toString() ?? 'Term Examination',
      term: json['term']?.toString() ?? 'Term 1',
      academicYear: json['academicYear']?.toString() ?? '2026-27',
      subjects: subs,
      teacherRemarks: json['teacherRemarks']?.toString() ?? 'Good progress. Keep it up!',
      isPublished: json['isPublished'] != false,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'examName': examName,
    'term': term,
    'academicYear': academicYear,
    'subjects': subjects.map((s) => s.toJson()).toList(),
    'teacherRemarks': teacherRemarks,
    'isPublished': isPublished,
  };
}
