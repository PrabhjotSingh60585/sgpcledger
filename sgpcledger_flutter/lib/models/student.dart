/// Domain model representing an enrolled student in the SGPC Ledger ERP
class Student {
  final String id;
  final String name;
  final String admissionNo;
  final String className;
  final String classId;
  final String section;
  final String rollNo;
  final String branchId;
  final String branchName;
  final String branchCode;
  final String fatherName;
  final String motherName;
  final String fatherPhone;
  final String fatherEmail;
  final String contactNumber;
  final String address;
  final String dob;
  final String gender;
  final String bloodGroup;
  final String status;
  final String studentAccessCode;
  final String? photoUrl;
  final String? siblingGroupId;
  final bool siblingGroupVerified;
  final String? feeStructureId;

  const Student({
    required this.id,
    required this.name,
    required this.admissionNo,
    required this.className,
    this.classId = '',
    this.section = 'A',
    this.rollNo = '',
    required this.branchId,
    required this.branchName,
    this.branchCode = '',
    required this.fatherName,
    this.motherName = '',
    this.fatherPhone = '',
    this.fatherEmail = '',
    this.contactNumber = '',
    this.address = '',
    this.dob = '',
    this.gender = '',
    this.bloodGroup = '',
    this.status = 'Active',
    this.studentAccessCode = '',
    this.photoUrl,
    this.siblingGroupId,
    this.siblingGroupVerified = false,
    this.feeStructureId,
  });

  factory Student.fromJson(Map<String, dynamic> json, {String? id}) {
    return Student(
      id: id ?? json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? json['studentName']?.toString() ?? 'Student',
      admissionNo: json['admissionNo']?.toString() ?? '',
      className: json['className']?.toString() ?? json['class']?.toString() ?? json['classId']?.toString() ?? 'Standard',
      classId: json['classId']?.toString() ?? '',
      section: json['section']?.toString() ?? 'A',
      rollNo: json['rollNo']?.toString() ?? json['rollNumber']?.toString() ?? '',
      branchId: json['branchId']?.toString() ?? '',
      branchName: json['branchName']?.toString() ?? 'SGPC School',
      branchCode: json['branchCode']?.toString() ?? '',
      fatherName: json['fatherName']?.toString() ?? 'Guardian',
      motherName: json['motherName']?.toString() ?? '',
      fatherPhone: json['fatherPhone']?.toString() ?? json['parentPhone']?.toString() ?? json['phone']?.toString() ?? '',
      fatherEmail: json['fatherEmail']?.toString() ?? json['parentEmail']?.toString() ?? '',
      contactNumber: json['phoneNumber']?.toString() ?? json['contactNumber']?.toString() ?? '',
      address: json['currentAddress']?.toString() ?? json['address']?.toString() ?? '',
      dob: json['dob']?.toString() ?? json['dateOfBirth']?.toString() ?? '',
      gender: json['gender']?.toString() ?? '',
      bloodGroup: json['bloodGroup']?.toString() ?? '',
      status: json['status']?.toString() ?? 'Active',
      studentAccessCode: json['studentAccessCode']?.toString() ?? json['accessCode']?.toString() ?? '',
      photoUrl: json['photoUrl']?.toString() ?? json['photoURL']?.toString(),
      siblingGroupId: json['siblingGroupId']?.toString(),
      siblingGroupVerified: json['siblingGroupVerified'] == true,
      feeStructureId: json['feeStructureId']?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'admissionNo': admissionNo,
    'className': className,
    'classId': classId,
    'section': section,
    'rollNo': rollNo,
    'branchId': branchId,
    'branchName': branchName,
    'branchCode': branchCode,
    'fatherName': fatherName,
    'motherName': motherName,
    'fatherPhone': fatherPhone,
    'fatherEmail': fatherEmail,
    'contactNumber': contactNumber,
    'address': address,
    'dob': dob,
    'gender': gender,
    'bloodGroup': bloodGroup,
    'status': status,
    'studentAccessCode': studentAccessCode,
    'photoUrl': photoUrl,
    'siblingGroupId': siblingGroupId,
    'siblingGroupVerified': siblingGroupVerified,
    'feeStructureId': feeStructureId,
  };
}
