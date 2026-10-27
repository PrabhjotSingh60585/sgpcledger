/// Attendance status enum
enum AttendanceStatus {
  present,
  absent,
  late,
  holiday,
  leave,
}

/// Daily attendance entry
class AttendanceDay {
  final DateTime date;
  final AttendanceStatus status;
  final String remarks;

  const AttendanceDay({
    required this.date,
    required this.status,
    this.remarks = '',
  });

  factory AttendanceDay.fromJson(Map<String, dynamic> json) {
    final statusStr = json['status']?.toString().toLowerCase() ?? 'present';
    AttendanceStatus parsedStatus = AttendanceStatus.present;
    if (statusStr == 'absent') parsedStatus = AttendanceStatus.absent;
    if (statusStr == 'late') parsedStatus = AttendanceStatus.late;
    if (statusStr == 'holiday') parsedStatus = AttendanceStatus.holiday;
    if (statusStr == 'leave') parsedStatus = AttendanceStatus.leave;

    return AttendanceDay(
      date: DateTime.tryParse(json['date']?.toString() ?? '') ?? DateTime.now(),
      status: parsedStatus,
      remarks: json['remarks']?.toString() ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
    'date': date.toIso8601String().substring(0, 10),
    'status': status.name,
    'remarks': remarks,
  };
}

/// Calculated attendance summary
class AttendanceStats {
  final int totalWorkingDays;
  final int daysPresent;
  final int daysAbsent;
  final int daysLate;
  final int approvedLeaves;

  const AttendanceStats({
    required this.totalWorkingDays,
    required this.daysPresent,
    required this.daysAbsent,
    this.daysLate = 0,
    this.approvedLeaves = 0,
  });

  double get percentage {
    if (totalWorkingDays <= 0) return 100.0;
    return ((daysPresent + (daysLate * 0.5)) / totalWorkingDays * 100).clamp(0.0, 100.0);
  }

  bool get isSafeAttendance => percentage >= 75.0;
}

/// Official student leave application
class LeaveRequest {
  final String id;
  final String studentId;
  final String studentName;
  final String reason;
  final String startDate;
  final String endDate;
  final String status; // 'Pending', 'Approved', 'Rejected'
  final String appliedAt;
  final String reviewerRemarks;

  const LeaveRequest({
    required this.id,
    required this.studentId,
    this.studentName = '',
    required this.reason,
    required this.startDate,
    required this.endDate,
    this.status = 'Pending',
    required this.appliedAt,
    this.reviewerRemarks = '',
  });

  factory LeaveRequest.fromJson(Map<String, dynamic> json, {String? id}) {
    return LeaveRequest(
      id: id ?? json['id']?.toString() ?? '',
      studentId: json['studentId']?.toString() ?? '',
      studentName: json['studentName']?.toString() ?? '',
      reason: json['reason']?.toString() ?? '',
      startDate: json['startDate']?.toString() ?? '',
      endDate: json['endDate']?.toString() ?? '',
      status: json['status']?.toString() ?? 'Pending',
      appliedAt: json['appliedAt']?.toString() ?? json['createdAt']?.toString() ?? '',
      reviewerRemarks: json['reviewerRemarks']?.toString() ?? json['remarks']?.toString() ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'studentId': studentId,
    'studentName': studentName,
    'reason': reason,
    'startDate': startDate,
    'endDate': endDate,
    'status': status,
    'appliedAt': appliedAt,
    'reviewerRemarks': reviewerRemarks,
  };
}
