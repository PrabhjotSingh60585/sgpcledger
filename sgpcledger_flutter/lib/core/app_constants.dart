/// SGPC Student Portal Application Constants
class AppConstants {
  static const String appName = 'SGPC Student Portal';
  static const String appVersion = '1.0.0';
  static const String organizationName = 'Shiromani Gurdwara Parbandhak Committee';
  static const String educationDepartment = 'Directorate of Education, SGPC';

  // Institutional Enterprise Software License
  static const String licenseKey = 'SGPC-EDU-ENTERPRISE-2026-X9821';
  static const String licenseStatus = 'Active Verified Enterprise License';
  static const String licenseOrganization = 'Shiromani Gurdwara Parbandhak Committee';

  // Default API Base URL (configurable at runtime or via environment)
  // For local Android emulator, 10.0.2.2 points to host machine
  // In production, points to the live SGPC Ledger deployed domain
  static const String defaultBaseUrl = 'http://10.0.2.2:3000';
  static const String liveBaseUrl = 'https://sgpcledger.web.app';

  // Storage Keys
  static const String keyAuthToken = 'sgpc_student_token';
  static const String keyStudentId = 'sgpc_student_id';
  static const String keyAccessCode = 'sgpc_access_code';
  static const String keyStudentData = 'sgpc_student_cache';
  static const String keyLanguage = 'sgpc_selected_lang';
  static const String keyThemeMode = 'sgpc_theme_mode';
  static const String keyBiometricEnabled = 'sgpc_biometric_enabled';
  static const String keySiblingsList = 'sgpc_sibling_students';

  // UPI configuration
  static const String defaultUpiVpa = 'sgpc.education@sbi';
  static const String defaultPayeeName = 'SGPC School Education Fund';
}
