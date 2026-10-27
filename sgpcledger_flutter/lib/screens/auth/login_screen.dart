import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/student.dart';
import '../../services/auth_service.dart';
import '../navigation/main_nav_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _accessCodeController = TextEditingController();
  final _passcodeController = TextEditingController();
  final _newPasscodeController = TextEditingController();
  final _confirmPasscodeController = TextEditingController();

  bool _isCodeVerified = false;
  bool _obscurePasscode = true;

  @override
  void dispose() {
    _accessCodeController.dispose();
    _passcodeController.dispose();
    _newPasscodeController.dispose();
    _confirmPasscodeController.dispose();
    super.dispose();
  }

  void _handleVerifyCode() async {
    final code = _accessCodeController.text.trim();
    final loc = Provider.of<AppLocalization>(context, listen: false);
    final auth = Provider.of<AuthService>(context, listen: false);

    if (code.length != 8) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(loc['err_invalid_code']),
          backgroundColor: AppTheme.accentRed,
        ),
      );
      return;
    }

    final success = await auth.lookupAccessCode(code);
    if (success && mounted) {
      setState(() {
        _isCodeVerified = true;
      });

      if (!auth.isPasscodeSet) {
        // First-time user needs to create passcode
        _showPasscodeSetupDialog();
      }
    } else if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(auth.errorMessage ?? loc['err_invalid_code']),
          backgroundColor: AppTheme.accentRed,
        ),
      );
    }
  }

  void _handleSignIn() async {
    final passcode = _passcodeController.text.trim();
    final loc = Provider.of<AppLocalization>(context, listen: false);
    final auth = Provider.of<AuthService>(context, listen: false);

    if (passcode.length != 6) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(loc['err_passcode_length']),
          backgroundColor: AppTheme.accentRed,
        ),
      );
      return;
    }

    final success = await auth.verifyPasscode(passcode);
    if (success && mounted) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const MainNavScreen()),
      );
    } else if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(auth.errorMessage ?? 'Authentication failed'),
          backgroundColor: AppTheme.accentRed,
        ),
      );
    }
  }

  void _showPasscodeSetupDialog() {
    final loc = Provider.of<AppLocalization>(context, listen: false);
    final auth = Provider.of<AuthService>(context, listen: false);

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.sgpcNavyCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Row(
          children: [
            const Icon(Icons.security, color: AppTheme.sgpcGold),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                loc['setup_passcode_title'],
                style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              loc['setup_passcode_desc'],
              style: TextStyle(fontSize: 13, color: Colors.white.withValues(alpha: 0.8)),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _newPasscodeController,
              keyboardType: TextInputType.number,
              maxLength: 6,
              obscureText: true,
              style: const TextStyle(color: Colors.white, letterSpacing: 8, fontSize: 18),
              decoration: InputDecoration(
                labelText: loc['create_passcode_label'],
                hintText: '******',
                counterText: '',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _confirmPasscodeController,
              keyboardType: TextInputType.number,
              maxLength: 6,
              obscureText: true,
              style: const TextStyle(color: Colors.white, letterSpacing: 8, fontSize: 18),
              decoration: InputDecoration(
                labelText: loc['confirm_passcode_label'],
                hintText: '******',
                counterText: '',
              ),
            ),
          ],
        ),
        actions: [
          ElevatedButton(
            onPressed: () async {
              final newPass = _newPasscodeController.text.trim();
              final confirmPass = _confirmPasscodeController.text.trim();

              if (newPass.length != 6 || confirmPass.length != 6) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(loc['err_passcode_length']), backgroundColor: AppTheme.accentRed),
                );
                return;
              }
              if (newPass != confirmPass) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(loc['err_passcode_mismatch']), backgroundColor: AppTheme.accentRed),
                );
                return;
              }

              Navigator.of(ctx).pop();
              final ok = await auth.setupPasscode(_accessCodeController.text.trim(), newPass, confirmPass);
              if (ok && mounted) {
                _passcodeController.text = newPass;
                _handleSignIn();
              }
            },
            child: Text(loc['btn_save_passcode']),
          ),
        ],
      ),
    );
  }

  void _handleDemoLogin() {
    final auth = Provider.of<AuthService>(context, listen: false);
    const demoStudent = Student(
      id: 'stu_demo_01',
      name: 'Gurleen Kaur',
      admissionNo: 'SGPC-2026-0412',
      className: 'Class 10',
      section: 'A',
      rollNo: '14',
      branchId: 'branch_amritsar',
      branchName: 'Guru Ram Das Academy, Amritsar',
      branchCode: 'GRDA-ASR',
      fatherName: 'S. Gurpreet Singh',
      motherName: 'Sardarni Harpreet Kaur',
      fatherPhone: '+91 98765 12345',
      fatherEmail: 'parent.gurleen@sgpcmail.org',
      contactNumber: '+91 98765 12345',
      address: 'House No. 42, Model Town, Amritsar, Punjab',
      dob: '2010-08-15',
      bloodGroup: 'B+',
      studentAccessCode: '7K9X2M4P',
    );

    const demoSibling = Student(
      id: 'stu_demo_02',
      name: 'Harman Singh',
      admissionNo: 'SGPC-2026-0891',
      className: 'Class 7',
      section: 'B',
      rollNo: '08',
      branchId: 'branch_amritsar',
      branchName: 'Guru Ram Das Academy, Amritsar',
      branchCode: 'GRDA-ASR',
      fatherName: 'S. Gurpreet Singh',
      motherName: 'Sardarni Harpreet Kaur',
      fatherPhone: '+91 98765 12345',
      fatherEmail: 'parent.gurleen@sgpcmail.org',
      contactNumber: '+91 98765 12345',
      address: 'House No. 42, Model Town, Amritsar, Punjab',
      dob: '2013-11-20',
      bloodGroup: 'B+',
      studentAccessCode: '4N8Y3Q9L',
    );

    auth.setAuthenticatedStudent(demoStudent);
    auth.addSibling(demoSibling);

    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const MainNavScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final auth = Provider.of<AuthService>(context);

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 440),
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                color: AppTheme.sgpcNavyCard,
                borderRadius: BorderRadius.circular(28),
                border: Border.all(
                  color: AppTheme.sgpcGold.withValues(alpha: 0.25),
                  width: 1.5,
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.4),
                    blurRadius: 30,
                    offset: const Offset(0, 15),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // Language Toggle Bar
                  Align(
                    alignment: Alignment.topRight,
                    child: TextButton.icon(
                      onPressed: () => loc.toggleLanguage(),
                      icon: const Icon(Icons.language, size: 16, color: AppTheme.sgpcGold),
                      label: Text(
                        loc.isPunjabi ? 'English' : 'ਪੰਜਾਬੀ',
                        style: const TextStyle(
                          color: AppTheme.sgpcGold,
                          fontWeight: FontWeight.bold,
                          fontSize: 13,
                        ),
                      ),
                      style: TextButton.styleFrom(
                        backgroundColor: AppTheme.sgpcGold.withValues(alpha: 0.1),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      ),
                    ),
                  ),

                  const SizedBox(height: 8),

                  // SGPC Emblem Icon
                  Center(
                    child: Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                        border: Border.all(color: AppTheme.sgpcGold, width: 2),
                      ),
                      child: const Icon(
                        Icons.school_rounded,
                        size: 48,
                        color: AppTheme.sgpcGold,
                      ),
                    ),
                  ),

                  const SizedBox(height: 16),

                  Text(
                    loc['app_title'],
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      letterSpacing: -0.5,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    loc['directorate'],
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppTheme.sgpcGold,
                      letterSpacing: 0.5,
                    ),
                  ),
                  const SizedBox(height: 24),

                  // Step 1: Student Access Code
                  Text(
                    loc['access_code_label'],
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _accessCodeController,
                    textCapitalization: TextCapitalization.characters,
                    maxLength: 8,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      letterSpacing: 4,
                    ),
                    decoration: InputDecoration(
                      hintText: loc['access_code_hint'],
                      counterText: '',
                      prefixIcon: const Icon(Icons.badge_outlined, color: AppTheme.sgpcGold),
                      suffixIcon: _isCodeVerified
                          ? const Icon(Icons.check_circle, color: AppTheme.accentGreen)
                          : null,
                    ),
                    onChanged: (val) {
                      if (_isCodeVerified) {
                        setState(() {
                          _isCodeVerified = false;
                        });
                      }
                    },
                  ),

                  const SizedBox(height: 16),

                  // Student Details Confirmation Banner (when verified)
                  if (_isCodeVerified && auth.pendingStudentInfo != null) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppTheme.accentGreen.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppTheme.accentGreen.withValues(alpha: 0.3)),
                      ),
                      child: Row(
                        children: [
                          const Icon(Icons.verified_user, color: AppTheme.accentGreen, size: 24),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  auth.pendingStudentInfo!['name']?.toString() ?? 'Student Verified',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: Colors.white,
                                    fontSize: 14,
                                  ),
                                ),
                                Text(
                                  'Class: ${auth.pendingStudentInfo!['className'] ?? ''} • Adm: ${auth.pendingStudentInfo!['admissionNo'] ?? ''}',
                                  style: TextStyle(
                                    color: Colors.white.withValues(alpha: 0.7),
                                    fontSize: 12,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                  ],

                  // Step 2: Passcode Entry (if code verified)
                  if (_isCodeVerified) ...[
                    Text(
                      loc['enter_passcode_label'],
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _passcodeController,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      obscureText: _obscurePasscode,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 20,
                        fontWeight: FontWeight.bold,
                        letterSpacing: 8,
                      ),
                      decoration: InputDecoration(
                        hintText: loc['enter_passcode_hint'],
                        counterText: '',
                        prefixIcon: const Icon(Icons.lock_outline, color: AppTheme.sgpcGold),
                        suffixIcon: IconButton(
                          icon: Icon(
                            _obscurePasscode ? Icons.visibility_off : Icons.visibility,
                            color: Colors.white60,
                          ),
                          onPressed: () {
                            setState(() {
                              _obscurePasscode = !_obscurePasscode;
                            });
                          },
                        ),
                      ),
                    ),
                    const SizedBox(height: 20),
                    ElevatedButton(
                      onPressed: auth.state == AuthState.authenticating ? null : _handleSignIn,
                      child: auth.state == AuthState.authenticating
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.black),
                            )
                          : Text(loc['btn_sign_in']),
                    ),
                  ] else ...[
                    ElevatedButton(
                      onPressed: auth.state == AuthState.authenticating ? null : _handleVerifyCode,
                      child: auth.state == AuthState.authenticating
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.black),
                            )
                          : Text(loc['btn_verify_code']),
                    ),
                  ],

                  const SizedBox(height: 24),
                  const Divider(color: Colors.white12),
                  const SizedBox(height: 16),

                  // Demo student quick test button
                  OutlinedButton.icon(
                    onPressed: _handleDemoLogin,
                    icon: const Icon(Icons.fast_forward, size: 18, color: AppTheme.sgpcGold),
                    label: const Text(
                      'Explore as Enrolled Student & Parent',
                      style: TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
                    ),
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      side: BorderSide(color: AppTheme.sgpcGold.withValues(alpha: 0.4)),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    ),
                  ),

                  const SizedBox(height: 16),

                  // Security notice footer
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.shield, size: 14, color: AppTheme.sgpcGold),
                      const SizedBox(width: 6),
                      Text(
                        'Secure Multi-Factor End-to-End Encryption',
                        style: TextStyle(
                          fontSize: 11,
                          color: Colors.white.withValues(alpha: 0.5),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
