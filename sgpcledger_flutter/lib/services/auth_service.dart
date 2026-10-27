import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/app_constants.dart';
import '../models/student.dart';
import 'api_service.dart';

/// Authentication state enum
enum AuthState {
  unauthenticated,
  authenticating,
  authenticated,
  error,
}

/// Service managing student authentication, parent passcodes, session lifecycle, and sibling switching
class AuthService extends ChangeNotifier {
  final ApiService _apiService;

  AuthState _state = AuthState.unauthenticated;
  Student? _currentStudent;
  List<Student> _siblingStudents = [];
  String? _authToken;
  String? _activeChallengeId;
  Map<String, dynamic>? _pendingStudentInfo;
  bool _isPasscodeSet = false;
  String? _errorMessage;
  bool _isBiometricEnabled = false;

  AuthService(this._apiService) {
    _loadPersistedSession();
  }

  // Getters
  AuthState get state => _state;
  bool get isAuthenticated => _state == AuthState.authenticated && _currentStudent != null;
  Student? get currentStudent => _currentStudent;
  List<Student> get siblingStudents => _siblingStudents;
  bool get hasSiblings => _siblingStudents.length > 1;
  String? get authToken => _authToken;
  String? get activeChallengeId => _activeChallengeId;
  Map<String, dynamic>? get pendingStudentInfo => _pendingStudentInfo;
  bool get isPasscodeSet => _isPasscodeSet;
  String? get errorMessage => _errorMessage;
  bool get isBiometricEnabled => _isBiometricEnabled;

  /// Loads previously saved session on app launch
  Future<void> _loadPersistedSession() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      _authToken = prefs.getString(AppConstants.keyAuthToken);
      _isBiometricEnabled = prefs.getBool(AppConstants.keyBiometricEnabled) ?? false;

      final studentJsonStr = prefs.getString(AppConstants.keyStudentData);
      if (studentJsonStr != null && studentJsonStr.isNotEmpty) {
        final Map<String, dynamic> data = jsonDecode(studentJsonStr);
        _currentStudent = Student.fromJson(data);
        _state = AuthState.authenticated;

        // Load siblings if stored
        final siblingsStr = prefs.getString(AppConstants.keySiblingsList);
        if (siblingsStr != null) {
          final List list = jsonDecode(siblingsStr);
          _siblingStudents = list.map((item) => Student.fromJson(item)).toList();
        } else {
          _siblingStudents = [_currentStudent!];
        }

        notifyListeners();
      }
    } catch (e) {
      debugPrint('[AuthService] Error loading session: $e');
    }
  }

  /// Step 1: Look up student using 8-character access code
  Future<bool> lookupAccessCode(String code) async {
    _state = AuthState.authenticating;
    _errorMessage = null;
    notifyListeners();

    final clean = code.trim().toUpperCase();
    final res = await _apiService.postStudentAccess({
      'action': 'lookup-code',
      'code': clean,
    });

    if (res.success && res.data != null) {
      _activeChallengeId = res.data!['challengeId']?.toString();
      _pendingStudentInfo = res.data!['student'] as Map<String, dynamic>?;
      _isPasscodeSet = res.data!['passcodeSet'] == true;
      _state = AuthState.unauthenticated;
      notifyListeners();
      return true;
    } else {
      _state = AuthState.error;
      _errorMessage = res.error ?? 'Student access code not found.';
      notifyListeners();
      return false;
    }
  }

  /// Step 2a: Create new 6-digit dashboard passcode (first time setup)
  Future<bool> setupPasscode(String code, String passcode, String confirmPasscode) async {
    _state = AuthState.authenticating;
    _errorMessage = null;
    notifyListeners();

    final clean = code.trim().toUpperCase();
    final res = await _apiService.postStudentAccess({
      'action': 'setup-passcode',
      'code': clean,
      'passcode': passcode.trim(),
      'confirmPasscode': confirmPasscode.trim(),
    });

    if (res.success) {
      _isPasscodeSet = true;
      // Immediately verify to create session
      return await lookupAccessCode(clean);
    } else {
      _state = AuthState.error;
      _errorMessage = res.error ?? 'Could not create passcode. Please try again.';
      notifyListeners();
      return false;
    }
  }

  /// Step 2b: Verify 6-digit parent passcode and complete login
  Future<bool> verifyPasscode(String passcode) async {
    if (_activeChallengeId == null) {
      _errorMessage = 'Verification expired. Please enter access code again.';
      _state = AuthState.error;
      notifyListeners();
      return false;
    }

    _state = AuthState.authenticating;
    _errorMessage = null;
    notifyListeners();

    final res = await _apiService.postStudentAccess({
      'action': 'verify-passcode',
      'challengeId': _activeChallengeId,
      'passcode': passcode.trim(),
    });

    if (res.success && res.data != null) {
      _authToken = res.data!['customToken']?.toString() ?? 'session_active';
      
      // Construct student profile from pending verification data
      final info = _pendingStudentInfo ?? {};
      final student = Student(
        id: info['id']?.toString() ?? 'student_${DateTime.now().millisecondsSinceEpoch}',
        name: info['name']?.toString() ?? 'Student',
        admissionNo: info['admissionNo']?.toString() ?? '',
        className: info['className']?.toString() ?? 'Class',
        branchId: info['branchId']?.toString() ?? 'branch_1',
        branchName: info['branchName']?.toString() ?? 'SGPC School',
        fatherName: info['fatherName']?.toString() ?? 'Parent',
      );

      await _persistSession(student, _authToken!);
      return true;
    } else {
      _state = AuthState.error;
      _errorMessage = res.error ?? 'Incorrect passcode. Please check and try again.';
      notifyListeners();
      return false;
    }
  }

  /// Save authenticated session to local SharedPreferences
  Future<void> _persistSession(Student student, String token) async {
    _currentStudent = student;
    _authToken = token;
    _state = AuthState.authenticated;
    if (!_siblingStudents.any((s) => s.id == student.id)) {
      _siblingStudents.add(student);
    }

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(AppConstants.keyAuthToken, token);
      await prefs.setString(AppConstants.keyStudentId, student.id);
      await prefs.setString(AppConstants.keyStudentData, jsonEncode(student.toJson()));
      await prefs.setString(AppConstants.keySiblingsList, jsonEncode(_siblingStudents.map((s) => s.toJson()).toList()));
    } catch (_) {}

    notifyListeners();
  }

  /// Allows parent to switch between enrolled siblings
  void switchActiveStudent(Student student) async {
    if (_currentStudent?.id == student.id) return;
    _currentStudent = student;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(AppConstants.keyStudentData, jsonEncode(student.toJson()));
    } catch (_) {}
    notifyListeners();
  }

  /// Adds a verified sibling student to the parent's portal session
  void addSibling(Student sibling) async {
    if (!_siblingStudents.any((s) => s.id == sibling.id)) {
      _siblingStudents.add(sibling);
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(AppConstants.keySiblingsList, jsonEncode(_siblingStudents.map((s) => s.toJson()).toList()));
      } catch (_) {}
      notifyListeners();
    }
  }

  /// Toggles biometric unlock
  Future<void> setBiometricEnabled(bool enabled) async {
    _isBiometricEnabled = enabled;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(AppConstants.keyBiometricEnabled, enabled);
    notifyListeners();
  }

  /// Fast demo/offline sign-in for authorized student testing
  void setAuthenticatedStudent(Student student) async {
    await _persistSession(student, 'demo_session_token');
  }

  /// Signs out and purges confidential session tokens and memory cache
  Future<void> signOut() async {
    _state = AuthState.unauthenticated;
    _currentStudent = null;
    _siblingStudents = [];
    _authToken = null;
    _activeChallengeId = null;
    _pendingStudentInfo = null;

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(AppConstants.keyAuthToken);
      await prefs.remove(AppConstants.keyStudentId);
      await prefs.remove(AppConstants.keyStudentData);
      await prefs.remove(AppConstants.keySiblingsList);
    } catch (_) {}

    notifyListeners();
  }
}
