/// Fee head item (e.g. Tuition Fee, Admission Fee, Transport Fee)
class FeeHead {
  final String headId;
  final String headName;
  final double dueAmount;
  final double paidAmount;

  const FeeHead({
    required this.headId,
    required this.headName,
    required this.dueAmount,
    this.paidAmount = 0.0,
  });

  double get pendingAmount => (dueAmount - paidAmount).clamp(0.0, double.infinity);

  factory FeeHead.fromJson(Map<String, dynamic> json) {
    return FeeHead(
      headId: json['headId']?.toString() ?? json['id']?.toString() ?? '',
      headName: json['headName']?.toString() ?? json['name']?.toString() ?? 'Fee Head',
      dueAmount: (json['dueAmount'] ?? json['amount'] ?? 0).toDouble(),
      paidAmount: (json['paidAmount'] ?? 0).toDouble(),
    );
  }

  Map<String, dynamic> toJson() => {
    'headId': headId,
    'headName': headName,
    'dueAmount': dueAmount,
    'paidAmount': paidAmount,
  };
}

/// Assigned Class Fee Structure
class FeeStructure {
  final String id;
  final String branchId;
  final String classId;
  final double totalAmount;
  final List<FeeHead> feeHeads;

  const FeeStructure({
    required this.id,
    required this.branchId,
    required this.classId,
    required this.totalAmount,
    required this.feeHeads,
  });

  factory FeeStructure.fromJson(Map<String, dynamic> json, {String? id}) {
    final headsRaw = json['feeHeads'] ?? json['heads'] ?? [];
    final List<FeeHead> heads = [];
    if (headsRaw is List) {
      for (final h in headsRaw) {
        if (h is Map<String, dynamic>) {
          heads.add(FeeHead.fromJson(h));
        }
      }
    }
    return FeeStructure(
      id: id ?? json['id']?.toString() ?? '',
      branchId: json['branchId']?.toString() ?? '',
      classId: json['classId']?.toString() ?? '',
      totalAmount: (json['totalAmount'] ?? json['amount'] ?? 0).toDouble(),
      feeHeads: heads,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'branchId': branchId,
    'classId': classId,
    'totalAmount': totalAmount,
    'feeHeads': feeHeads.map((h) => h.toJson()).toList(),
  };
}

/// Official Bank-Verified Student Fee Receipt
class StudentReceipt {
  final String id;
  final String receiptNo;
  final String studentId;
  final String studentName;
  final String date;
  final double amount;
  final String paymentMode;
  final String status;
  final String narration;
  final List<Map<String, dynamic>> feeHeads;

  const StudentReceipt({
    required this.id,
    required this.receiptNo,
    required this.studentId,
    this.studentName = '',
    required this.date,
    required this.amount,
    this.paymentMode = 'UPI',
    this.status = 'verified',
    this.narration = '',
    this.feeHeads = const [],
  });

  factory StudentReceipt.fromJson(Map<String, dynamic> json, {String? id}) {
    return StudentReceipt(
      id: id ?? json['id']?.toString() ?? '',
      receiptNo: json['receiptNo']?.toString() ?? json['receiptNumber']?.toString() ?? 'REC',
      studentId: json['studentId']?.toString() ?? '',
      studentName: json['studentName']?.toString() ?? '',
      date: json['date']?.toString() ?? json['paymentDate']?.toString() ?? (json['createdAt'] != null ? json['createdAt'].toString().substring(0, 10) : ''),
      amount: (json['amount'] ?? json['paidAmount'] ?? 0).toDouble(),
      paymentMode: json['paymentMode']?.toString() ?? json['mode']?.toString() ?? 'Online / UPI',
      status: json['status']?.toString() ?? 'verified',
      narration: json['narration']?.toString() ?? json['remarks']?.toString() ?? '',
      feeHeads: json['feeHeads'] is List ? List<Map<String, dynamic>>.from(json['feeHeads']) : [],
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'receiptNo': receiptNo,
    'studentId': studentId,
    'studentName': studentName,
    'date': date,
    'amount': amount,
    'paymentMode': paymentMode,
    'status': status,
    'narration': narration,
    'feeHeads': feeHeads,
  };
}

/// Comprehensive fee ledger summary calculated for a student
class FeeLedgerSummary {
  final double totalAnnualFee;
  final double totalPaid;
  final double discount;
  final double fine;
  final List<FeeHead> heads;
  final List<StudentReceipt> receipts;

  const FeeLedgerSummary({
    required this.totalAnnualFee,
    required this.totalPaid,
    this.discount = 0.0,
    this.fine = 0.0,
    required this.heads,
    required this.receipts,
  });

  double get netFeeDue => (totalAnnualFee - discount + fine).clamp(0.0, double.infinity);
  double get outstandingBalance => (netFeeDue - totalPaid).clamp(0.0, double.infinity);
  bool get isFullyPaid => outstandingBalance <= 0.0;
}
