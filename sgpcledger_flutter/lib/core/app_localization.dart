import 'package:flutter/foundation.dart';

/// Language enum for SGPC Student Portal
enum AppLanguage {
  english,
  punjabi,
}

/// Comprehensive bilingual localization service for English and Punjabi (Gurmukhi)
class AppLocalization extends ChangeNotifier {
  AppLanguage _currentLanguage = AppLanguage.english;

  AppLanguage get currentLanguage => _currentLanguage;
  bool get isPunjabi => _currentLanguage == AppLanguage.punjabi;

  void setLanguage(AppLanguage language) {
    if (_currentLanguage != language) {
      _currentLanguage = language;
      notifyListeners();
    }
  }

  void toggleLanguage() {
    setLanguage(isPunjabi ? AppLanguage.english : AppLanguage.punjabi);
  }

  String translate(String key) {
    final langMap = isPunjabi ? _punjabiStrings : _englishStrings;
    return langMap[key] ?? _englishStrings[key] ?? key;
  }

  // Shorthand operator
  String operator [](String key) => translate(key);

  static final Map<String, String> _englishStrings = {
    // Navigation
    'nav_home': 'Home',
    'nav_academics': 'Academics',
    'nav_fees': 'Fees',
    'nav_attendance': 'Attendance',
    'nav_more': 'More',

    // App Headers & Branding
    'app_title': 'SGPC Student Portal',
    'org_name': 'Shiromani Gurdwara Parbandhak Committee',
    'tagline': 'Student & Parent Educational Gateway',
    'directorate': 'Directorate of Education',

    // Auth
    'login_title': 'Student & Parent Login',
    'login_subtitle': 'Enter the 8-character Student Access Code issued by your school branch.',
    'access_code_label': 'Student Access Code',
    'access_code_hint': 'e.g. 7K9X2M4P',
    'enter_passcode_label': '6-Digit Dashboard Passcode',
    'enter_passcode_hint': 'Enter 6 digits',
    'btn_verify_code': 'Verify Access Code',
    'btn_sign_in': 'Sign In to Portal',
    'first_time_setup': 'First time logging in?',
    'setup_passcode_title': 'Create Dashboard Passcode',
    'setup_passcode_desc': 'Create a confidential 6-digit passcode to protect your child\'s portal on this device.',
    'create_passcode_label': 'New 6-Digit Passcode',
    'confirm_passcode_label': 'Confirm 6-Digit Passcode',
    'btn_save_passcode': 'Create Passcode & Sign In',
    'err_invalid_code': 'Please enter a valid 8-character access code.',
    'err_passcode_mismatch': 'The passcodes do not match. Please re-enter.',
    'err_passcode_length': 'Passcode must be exactly 6 digits.',
    'biometric_unlock': 'Unlock with Fingerprint / Face ID',
    'logout': 'Sign Out',
    'logout_confirm': 'Are you sure you want to sign out from the student portal?',

    // Dashboard
    'welcome_back': 'Welcome Back,',
    'admission_no': 'Admission No',
    'class_section': 'Class & Section',
    'roll_no': 'Roll No',
    'branch': 'Branch',
    'session': 'Session 2026-27',
    'attendance_summary': 'Attendance Overview',
    'present_today': 'Present Today',
    'absent_today': 'Absent Today',
    'attendance_rate': 'Attendance Rate',
    'pending_fee_alert': 'Outstanding Fee Due',
    'btn_pay_now': 'Pay Now',
    'no_fee_due': 'All Fees Cleared',
    'todays_classes': 'Today\'s Timetable',
    'recent_notices': 'School Announcements',
    'quick_actions': 'Quick Actions',
    'action_pay_fees': 'Pay Fees',
    'action_view_id': 'Student ID',
    'action_homework': 'Homework',
    'action_apply_leave': 'Apply Leave',

    // Fees
    'fees_title': 'Fee Ledger & Payments',
    'tab_overview': 'Fee Breakdown',
    'tab_pay': 'Make Payment',
    'tab_receipts': 'Receipts',
    'total_annual_fee': 'Total Annual Fee',
    'paid_amount': 'Paid Amount',
    'pending_balance': 'Outstanding Balance',
    'concession_discount': 'Discount / Scholarship',
    'fine_amount': 'Fine / Late Fee',
    'fee_heads': 'Applicable Fee Heads',
    'tuition_fee': 'Tuition Fee',
    'admission_fee': 'Admission Fee',
    'annual_charges': 'Annual Charges',
    'transport_fee': 'Transport Fee',
    'exam_fee': 'Examination Fee',
    'computer_fee': 'Computer / Lab Fee',
    'payment_amount_label': 'Payment Amount (₹)',
    'payment_options': 'Payment Options',
    'full_balance': 'Full Balance',
    'custom_amount': 'Custom Amount',
    'select_payment_method': 'Select Payment Mode',
    'upi_qr_code': 'Dynamic UPI QR Code',
    'upi_apps': 'UPI Apps (GPay, PhonePe, Paytm)',
    'net_banking': 'Net Banking / Card Gateway',
    'scan_to_pay': 'Scan QR with any UPI app on phone',
    'payment_reference': 'UTR / Transaction Ref',
    'verify_payment': 'I Have Completed Payment',
    'download_receipt': 'Download Receipt PDF',
    'receipt_no': 'Receipt #',
    'date': 'Date',
    'payment_mode': 'Mode',
    'amount': 'Amount',
    'status': 'Status',
    'status_verified': 'Bank Verified',
    'status_pending': 'Pending Reconciliation',

    // Attendance
    'attendance_title': 'Attendance Record',
    'monthly_calendar': 'Monthly Attendance Calendar',
    'working_days': 'Working Days',
    'days_present': 'Days Present',
    'days_absent': 'Days Absent',
    'days_late': 'Days Late',
    'leave_management': 'Leave Requests',
    'apply_leave': 'Apply for Leave',
    'leave_reason': 'Reason for Absence',
    'leave_from': 'From Date',
    'leave_to': 'To Date',
    'btn_submit_leave': 'Submit Leave Application',
    'leave_history': 'Previous Applications',
    'leave_status_approved': 'Approved',
    'leave_status_pending': 'Under Review',
    'leave_status_rejected': 'Rejected',

    // Academics & Homework
    'academics_title': 'Academics & Homework',
    'tab_homework': 'Homework',
    'tab_timetable': 'Class Timetable',
    'homework_due': 'Due Date',
    'homework_status_pending': 'Pending',
    'homework_status_submitted': 'Submitted',
    'homework_status_graded': 'Graded',
    'teacher_remarks': 'Teacher Remarks',
    'btn_submit_work': 'Upload / Submit Assignment',

    // Timetable
    'day_monday': 'Mon',
    'day_tuesday': 'Tue',
    'day_wednesday': 'Wed',
    'day_thursday': 'Thu',
    'day_friday': 'Fri',
    'day_saturday': 'Sat',
    'period': 'Period',
    'room': 'Room',
    'teacher': 'Teacher',

    // Examinations & Results
    'exams_title': 'Examinations & Report Cards',
    'exam_schedule': 'Exam Datesheet',
    'report_cards': 'Term Report Cards',
    'max_marks': 'Max Marks',
    'marks_obtained': 'Obtained',
    'percentage': 'Percentage',
    'grade': 'Grade',
    'rank': 'Rank',
    'download_report_card': 'Download Report Card PDF',

    // Profile & ID Card
    'profile_title': 'Student Profile',
    'personal_info': 'Personal Information',
    'parent_info': 'Parent / Guardian Information',
    'father_name': 'Father\'s Name',
    'mother_name': 'Mother\'s Name',
    'contact_phone': 'Contact Phone',
    'email_address': 'Email Address',
    'home_address': 'Residential Address',
    'blood_group': 'Blood Group',
    'dob': 'Date of Birth',
    'id_card_preview': 'Digital Student ID Card',

    // Notices & Learning
    'notices_title': 'Notices & Circulars',
    'learning_title': 'Learning Centre',
    'study_material': 'Study Notes & Materials',
    'video_lessons': 'Video Lectures',
    'ask_doubt': 'Submit Doubt to Teacher',

    // Transport & Other
    'transport_title': 'Bus Transport',
    'bus_route': 'Route Number',
    'bus_stop': 'Allocated Stop',
    'vehicle_no': 'Bus Number',
    'driver_contact': 'Driver / Attendant Contact',
    'helpdesk_title': 'Helpdesk & Grievance',
    'language_toggle': 'ਭਾਸ਼ਾ ਬਦਲੋ (Switch to Punjabi)',
  };

  static final Map<String, String> _punjabiStrings = {
    // Navigation
    'nav_home': 'ਮੁੱਖ ਪੰਨਾ',
    'nav_academics': 'ਪੜ੍ਹਾਈ',
    'nav_fees': 'ਫੀਸਾਂ',
    'nav_attendance': 'ਹਾਜ਼ਰੀ',
    'nav_more': 'ਹੋਰ',

    // App Headers & Branding
    'app_title': 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ',
    'org_name': 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ',
    'tagline': 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਮਾਪਿਆਂ ਲਈ ਵਿੱਦਿਅਕ ਪੋਰਟਲ',
    'directorate': 'ਵਿੱਦਿਆ ਡਾਇਰੈਕਟੋਰੇਟ',

    // Auth
    'login_title': 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਮਾਪੇ ਲੌਗਇਨ',
    'login_subtitle': 'ਸਕੂਲ ਬ੍ਰਾਂਚ ਵੱਲੋਂ ਜਾਰੀ ਕੀਤਾ 8-ਅੱਖਰਾਂ ਦਾ ਐਕਸੈਸ ਕੋਡ ਦਰਜ ਕਰੋ।',
    'access_code_label': 'ਵਿਦਿਆਰਥੀ ਐਕਸੈਸ ਕੋਡ',
    'access_code_hint': 'ਉਦਾਹਰਣ: 7K9X2M4P',
    'enter_passcode_label': '6-ਅੰਕੀ ਡੈਸ਼ਬੋਰਡ ਪਾਸਕੋਡ',
    'enter_passcode_hint': '6 ਅੰਕ ਦਰਜ ਕਰੋ',
    'btn_verify_code': 'ਐਕਸੈਸ ਕੋਡ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ',
    'btn_sign_in': 'ਪੋਰਟਲ ਵਿੱਚ ਦਾਖਲ ਹੋਵੋ',
    'first_time_setup': 'ਪਹਿਲੀ ਵਾਰ ਲੌਗਇਨ ਕਰ ਰਹੇ ਹੋ?',
    'setup_passcode_title': 'ਨਵਾਂ ਡੈਸ਼ਬੋਰਡ ਪਾਸਕੋਡ ਬਣਾਓ',
    'setup_passcode_desc': 'ਇਸ ਡਿਵਾਈਸ ਉੱਤੇ ਸੁਰੱਖਿਆ ਲਈ ਆਪਣਾ 6-ਅੰਕੀ ਗੁਪਤ ਪਾਸਕੋਡ ਸੈੱਟ ਕਰੋ।',
    'create_passcode_label': 'ਨਵਾਂ 6-ਅੰਕੀ ਪਾਸਕੋਡ',
    'confirm_passcode_label': 'ਪਾਸਕੋਡ ਦੁਬਾਰਾ ਦਰਜ ਕਰੋ',
    'btn_save_passcode': 'ਪਾਸਕੋਡ ਬਣਾਓ ਅਤੇ ਲੌਗਇਨ ਕਰੋ',
    'err_invalid_code': 'ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ 8-ਅੱਖਰੀ ਐਕਸੈਸ ਕੋਡ ਦਰਜ ਕਰੋ।',
    'err_passcode_mismatch': 'ਪਾਸਕੋਡ ਮੇਲ ਨਹੀਂ ਖਾਂਦੇ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
    'err_passcode_length': 'ਪਾਸਕੋਡ ਪੂਰੇ 6 ਅੰਕਾਂ ਦਾ ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ।',
    'biometric_unlock': 'ਫਿੰਗਰਪ੍ਰਿੰਟ / ਫੇਸ ਆਈਡੀ ਨਾਲ ਅਨਲੌਕ ਕਰੋ',
    'logout': 'ਲਾਗ ਆਉਟ',
    'logout_confirm': 'ਕੀ ਤੁਸੀਂ ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ ਤੋਂ ਲਾਗ ਆਉਟ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?',

    // Dashboard
    'welcome_back': 'ਜੀ ਆਇਆਂ ਨੂੰ,',
    'admission_no': 'ਦਾਖਲਾ ਨੰਬਰ',
    'class_section': 'ਜਮਾਤ ਅਤੇ ਸੈਕਸ਼ਨ',
    'roll_no': 'ਰੋਲ ਨੰਬਰ',
    'branch': 'ਸਕੂਲ ਬ੍ਰਾਂਚ',
    'session': 'ਸੈਸ਼ਨ 2026-27',
    'attendance_summary': 'ਹਾਜ਼ਰੀ ਦਾ ਵੇਰਵਾ',
    'present_today': 'ਅੱਜ ਹਾਜ਼ਰ',
    'absent_today': 'ਅੱਜ ਗੈਰਹਾਜ਼ਰ',
    'attendance_rate': 'ਕੁੱਲ ਹਾਜ਼ਰੀ ਦਰ',
    'pending_fee_alert': 'ਬਕਾਇਆ ਫੀਸ',
    'btn_pay_now': 'ਫੀਸ ਭਰੋ',
    'no_fee_due': 'ਸਾਰੀ ਫੀਸ ਜਮ੍ਹਾਂ ਹੈ',
    'todays_classes': 'ਅੱਜ ਦਾ ਟਾਈਮ-ਟੇਬਲ',
    'recent_notices': 'ਸਕੂਲ ਸੂਚਨਾਵਾਂ',
    'quick_actions': 'ਮੁੱਖ ਸੇਵਾਵਾਂ',
    'action_pay_fees': 'ਫੀਸ ਭਰੋ',
    'action_view_id': 'ਵਿਦਿਆਰਥੀ ਆਈ.ਡੀ.',
    'action_homework': 'ਘਰ ਦਾ ਕੰਮ',
    'action_apply_leave': 'ਛੁੱਟੀ ਲਈ ਅਰਜ਼ੀ',

    // Fees
    'fees_title': 'ਫੀਸ ਵੇਰਵਾ ਅਤੇ ਆਨਲਾਈਨ ਭੁਗਤਾਨ',
    'tab_overview': 'ਫੀਸ ਵੇਰਵਾ',
    'tab_pay': 'ਆਨਲਾਈਨ ਭੁਗਤਾਨ',
    'tab_receipts': 'ਰਸੀਦਾਂ',
    'total_annual_fee': 'ਸਾਲਾਨਾ ਕੁੱਲ ਫੀਸ',
    'paid_amount': 'ਜਮ੍ਹਾਂ ਕਰਵਾਈ ਫੀਸ',
    'pending_balance': 'ਬਾਕੀ ਰਹਿੰਦੀ ਰਕਮ',
    'concession_discount': 'ਛੋਟ / ਵਜ਼ੀਫਾ',
    'fine_amount': 'ਜੁਰਮਾਨਾ',
    'fee_heads': 'ਫੀਸ ਦੇ ਮੱਦ',
    'tuition_fee': 'ਟਿਊਸ਼ਨ ਫੀਸ',
    'admission_fee': 'ਦਾਖਲਾ ਫੀਸ',
    'annual_charges': 'ਸਾਲਾਨਾ ਖਰਚੇ',
    'transport_fee': 'ਬੱਸ ਫੀਸ',
    'exam_fee': 'ਇਮਤਿਹਾਨ ਫੀਸ',
    'computer_fee': 'ਕੰਪਿਊਟਰ ਫੀਸ',
    'payment_amount_label': 'ਭੁਗਤਾਨ ਰਕਮ (₹)',
    'payment_options': 'ਭੁਗਤਾਨ ਵਿਕਲਪ',
    'full_balance': 'ਪੂਰਾ ਬਕਾਇਆ',
    'custom_amount': 'ਮਨਮਰਜ਼ੀ ਦੀ ਰਕਮ',
    'select_payment_method': 'ਭੁਗਤਾਨ ਦਾ ਤਰੀਕਾ ਚੁਣੋ',
    'upi_qr_code': 'ਡਾਇਨਾਮਿਕ ਯੂ.ਪੀ.ਆਈ. QR ਕੋਡ',
    'upi_apps': 'ਯੂ.ਪੀ.ਆਈ. ਐਪਸ (GPay, PhonePe, Paytm)',
    'net_banking': 'ਨੈੱਟ ਬੈਂਕਿੰਗ / ਕਾਰਡ',
    'scan_to_pay': 'ਕਿਸੇ ਵੀ ਯੂ.ਪੀ.ਆਈ. ਐਪ ਰਾਹੀਂ ਸਕੈਨ ਕਰਕੇ ਭੁਗਤਾਨ ਕਰੋ',
    'payment_reference': 'UTR / ਲੈਣ-ਦੇਣ ਰੈਫਰੈਂਸ ਨੰਬਰ',
    'verify_payment': 'ਮੈਂ ਭੁਗਤਾਨ ਕਰ ਦਿੱਤਾ ਹੈ',
    'download_receipt': 'ਰਸੀਦ PDF ਡਾਊਨਲੋਡ ਕਰੋ',
    'receipt_no': 'ਰਸੀਦ ਨੰਬਰ',
    'date': 'ਮਿਤੀ',
    'payment_mode': 'ਤਰੀਕਾ',
    'amount': 'ਰਕਮ',
    'status': 'ਸਥਿਤੀ',
    'status_verified': 'ਬੈਂਕ ਵੱਲੋਂ ਪ੍ਰਮਾਣਿਤ',
    'status_pending': 'ਪੜਤਾਲ ਅਧੀਨ',

    // Attendance
    'attendance_title': 'ਹਾਜ਼ਰੀ ਰਿਕਾਰਡ',
    'monthly_calendar': 'ਮਹੀਨਾਵਾਰ ਹਾਜ਼ਰੀ ਕੈਲੰਡਰ',
    'working_days': 'ਕੁੱਲ ਸਕੂਲ ਦਿਨ',
    'days_present': 'ਹਾਜ਼ਰ ਦਿਨ',
    'days_absent': 'ਗੈਰਹਾਜ਼ਰ ਦਿਨ',
    'days_late': 'ਦੇਰੀ ਨਾਲ ਆਏ',
    'leave_management': 'ਛੁੱਟੀ ਦੀਆਂ ਅਰਜ਼ੀਆਂ',
    'apply_leave': 'ਛੁੱਟੀ ਲਈ ਅਰਜ਼ੀ ਦਿਓ',
    'leave_reason': 'ਛੁੱਟੀ ਦਾ ਕਾਰਨ',
    'leave_from': 'ਸ਼ੁਰੂਆਤੀ ਮਿਤੀ',
    'leave_to': 'ਅੰਤਿਮ ਮਿਤੀ',
    'btn_submit_leave': 'ਅਰਜ਼ੀ ਜਮ੍ਹਾਂ ਕਰੋ',
    'leave_history': 'ਪਿਛਲੀਆਂ ਅਰਜ਼ੀਆਂ',
    'leave_status_approved': 'ਮਨਜ਼ੂਰ',
    'leave_status_pending': 'ਪੜਤਾਲ ਅਧੀਨ',
    'leave_status_rejected': 'ਨਾ-ਮਨਜ਼ੂਰ',

    // Academics & Homework
    'academics_title': 'ਪੜ੍ਹਾਈ ਅਤੇ ਘਰ ਦਾ ਕੰਮ',
    'tab_homework': 'ਘਰ ਦਾ ਕੰਮ',
    'tab_timetable': 'ਜਮਾਤ ਦਾ ਟਾਈਮ-ਟੇਬਲ',
    'homework_due': 'ਜਮ੍ਹਾਂ ਕਰਵਾਉਣ ਦੀ ਆਖਰੀ ਮਿਤੀ',
    'homework_status_pending': 'ਬਾਕੀ',
    'homework_status_submitted': 'ਜਮ੍ਹਾਂ ਹੋ ਗਿਆ',
    'homework_status_graded': 'ਚੈੱਕ ਹੋ ਗਿਆ',
    'teacher_remarks': 'ਅਧਿਆਪਕ ਦੀ ਟਿੱਪਣੀ',
    'btn_submit_work': 'ਕੰਮ ਅੱਪਲੋਡ ਕਰੋ',

    // Timetable
    'day_monday': 'ਸੋਮ',
    'day_tuesday': 'ਮੰਗਲ',
    'day_wednesday': 'ਬੁੱਧ',
    'day_thursday': 'ਵੀਰ',
    'day_friday': 'ਸ਼ੁੱਕਰ',
    'day_saturday': 'ਸ਼ਨੀ',
    'period': 'ਪੀਰੀਅਡ',
    'room': 'ਕਮਰਾ ਨੰ.',
    'teacher': 'ਅਧਿਆਪਕ',

    // Examinations & Results
    'exams_title': 'ਪ੍ਰੀਖਿਆਵਾਂ ਅਤੇ ਨਤੀਜਾ ਕਾਰਡ',
    'exam_schedule': 'ਡੇਟਸ਼ੀਟ',
    'report_cards': 'ਨਤੀਜਾ ਕਾਰਡ',
    'max_marks': 'ਕੁੱਲ ਅੰਕ',
    'marks_obtained': 'ਪ੍ਰਾਪਤ ਅੰਕ',
    'percentage': 'ਫੀਸਦੀ',
    'grade': 'ਗਰੇਡ',
    'rank': 'ਦਰਜਾ',
    'download_report_card': 'ਰਿਪੋਰਟ ਕਾਰਡ PDF ਡਾਊਨਲੋਡ ਕਰੋ',

    // Profile & ID Card
    'profile_title': 'ਵਿਦਿਆਰਥੀ ਪ੍ਰੋਫਾਈਲ',
    'personal_info': 'ਨਿੱਜੀ ਜਾਣਕਾਰੀ',
    'parent_info': 'ਮਾਪਿਆਂ ਦਾ ਵੇਰਵਾ',
    'father_name': 'ਪਿਤਾ ਦਾ ਨਾਂ',
    'mother_name': 'ਮਾਤਾ ਦਾ ਨਾਂ',
    'contact_phone': 'ਸੰਪਰਕ ਫੋਨ',
    'email_address': 'ਈਮੇਲ ਪਤਾ',
    'home_address': 'ਘਰ ਦਾ ਪਤਾ',
    'blood_group': 'ਬਲੱਡ ਗਰੁੱਪ',
    'dob': 'ਜਨਮ ਮਿਤੀ',
    'id_card_preview': 'ਡਿਜੀਟਲ ਵਿਦਿਆਰਥੀ ਸ਼ਨਾਖਤੀ ਕਾਰਡ',

    // Notices & Learning
    'notices_title': 'ਸਕੂਲ ਸੂਚਨਾਵਾਂ',
    'learning_title': 'ਸਿੱਖਿਆ ਕੇਂਦਰ',
    'study_material': 'ਪੜ੍ਹਾਈ ਸਮੱਗਰੀ ਅਤੇ ਨੋਟਸ',
    'video_lessons': 'ਵੀਡੀਓ ਲੈਕਚਰ',
    'ask_doubt': 'ਅਧਿਆਪਕ ਨੂੰ ਸਵਾਲ ਪੁੱਛੋ',

    // Transport & Other
    'transport_title': 'ਸਕੂਲ ਬੱਸ ਸੇਵਾ',
    'bus_route': 'ਰੂਟ ਨੰਬਰ',
    'bus_stop': 'ਨਿਰਧਾਰਿਤ ਸਟਾਪ',
    'vehicle_no': 'ਬੱਸ ਨੰਬਰ',
    'driver_contact': 'ਡਰਾਈਵਰ ਦਾ ਸੰਪਰਕ',
    'helpdesk_title': 'ਮਦਦ ਅਤੇ ਸ਼ਿਕਾਇਤ ਨਿਵਾਰਨ',
    'language_toggle': 'Switch to English',
  };
}
