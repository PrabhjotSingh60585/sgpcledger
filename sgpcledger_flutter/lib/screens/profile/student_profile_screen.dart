import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_constants.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/student.dart';
import '../../services/auth_service.dart';

class StudentProfileScreen extends StatelessWidget {
  const StudentProfileScreen({super.key});

  void _showDigitalIdCard(BuildContext context, Student student, AppLocalization loc) {
    showDialog(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.transparent,
        child: Container(
          constraints: const BoxConstraints(maxWidth: 360),
          decoration: BoxDecoration(
            color: AppTheme.sgpcNavyMedium,
            borderRadius: BorderRadius.circular(28),
            border: Border.all(color: AppTheme.sgpcGold, width: 2),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.5),
                blurRadius: 30,
                offset: const Offset(0, 15),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // ID Card Header
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                decoration: const BoxDecoration(
                  color: AppTheme.sgpcNavyDark,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.school, color: AppTheme.sgpcGold, size: 28),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            student.branchName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white),
                          ),
                          Text(
                            loc['org_name'],
                            style: TextStyle(fontSize: 9, color: Colors.white.withValues(alpha: 0.6)),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),

              // ID Card Body
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  children: [
                    // Avatar
                    Container(
                      width: 80,
                      height: 80,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: AppTheme.sgpcGold, width: 2),
                        color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                      ),
                      child: Center(
                        child: Text(
                          student.name.isNotEmpty ? student.name[0] : 'S',
                          style: const TextStyle(fontSize: 32, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      student.name,
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${student.className} - ${student.section}',
                      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppTheme.sgpcGold),
                    ),
                    const SizedBox(height: 16),
                    const Divider(color: Colors.white12),
                    const SizedBox(height: 12),

                    _buildIdField('Admission No', student.admissionNo),
                    const SizedBox(height: 6),
                    _buildIdField('Father\'s Name', student.fatherName),
                    const SizedBox(height: 6),
                    _buildIdField('Emergency Contact', student.fatherPhone),
                    const SizedBox(height: 6),
                    _buildIdField('Blood Group', student.bloodGroup.isNotEmpty ? student.bloodGroup : 'B+'),
                    const SizedBox(height: 6),
                    _buildIdField('Session', '2026-27'),

                    const SizedBox(height: 20),

                    // Barcode / Verification Badge
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.4)),
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(Icons.qr_code, size: 20, color: AppTheme.sgpcGold),
                          const SizedBox(width: 8),
                          Text(
                            'SGPC-VERIFIED-CARD-${student.admissionNo}',
                            style: const TextStyle(fontSize: 10, letterSpacing: 1, fontWeight: FontWeight.bold, color: Colors.white70),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),

              // Close Button
              Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: TextButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: const Text('Close ID Card', style: TextStyle(color: AppTheme.sgpcGold)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  static Widget _buildIdField(String label, String value) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: const TextStyle(fontSize: 11, color: Colors.white60)),
        Text(value, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final auth = Provider.of<AuthService>(context);
    final student = auth.currentStudent;

    if (student == null) {
      return const Center(child: CircularProgressIndicator(color: AppTheme.sgpcGold));
    }

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      appBar: AppBar(
        backgroundColor: AppTheme.sgpcNavyDark,
        title: Text(loc['profile_title'], style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
        elevation: 0,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Top Student Card
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF1E3A5F), Color(0xFF0C2340)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.3)),
              ),
              child: Column(
                children: [
                  Container(
                    width: 76,
                    height: 76,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: AppTheme.sgpcGold, width: 2),
                      color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                    ),
                    child: Center(
                      child: Text(
                        student.name.isNotEmpty ? student.name[0] : 'S',
                        style: const TextStyle(fontSize: 32, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    student.name,
                    style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${student.className} (Section ${student.section}) • Roll No: ${student.rollNo.isNotEmpty ? student.rollNo : '—'}',
                    style: const TextStyle(fontSize: 13, color: AppTheme.sgpcGold, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton.icon(
                    onPressed: () => _showDigitalIdCard(context, student, loc),
                    icon: const Icon(Icons.badge, size: 18),
                    label: Text(loc['id_card_preview']),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.sgpcGold,
                      foregroundColor: Colors.black,
                      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 20),

            // Personal Information
            _buildSection(
              title: loc['personal_info'],
              icon: Icons.person,
              items: [
                _buildInfoRow('Full Name', student.name),
                _buildInfoRow(loc['admission_no'], student.admissionNo),
                _buildInfoRow(loc['class_section'], '${student.className} - ${student.section}'),
                _buildInfoRow(loc['dob'], student.dob.isNotEmpty ? student.dob : '15-08-2010'),
                _buildInfoRow(loc['blood_group'], student.bloodGroup.isNotEmpty ? student.bloodGroup : 'B+'),
                _buildInfoRow(loc['home_address'], student.address.isNotEmpty ? student.address : 'Model Town, Amritsar'),
              ],
            ),

            const SizedBox(height: 16),

            // Parent & Guardian Information
            _buildSection(
              title: loc['parent_info'],
              icon: Icons.family_restroom,
              items: [
                _buildInfoRow(loc['father_name'], student.fatherName),
                _buildInfoRow(loc['mother_name'], student.motherName.isNotEmpty ? student.motherName : '—'),
                _buildInfoRow(loc['contact_phone'], student.fatherPhone.isNotEmpty ? student.fatherPhone : '—'),
                _buildInfoRow(loc['email_address'], student.fatherEmail.isNotEmpty ? student.fatherEmail : '—'),
              ],
            ),

            const SizedBox(height: 16),

            // School & Branch Information
            _buildSection(
              title: 'School Branch & Academic Authority',
              icon: Icons.account_balance,
              items: [
                _buildInfoRow('Branch Name', student.branchName),
                _buildInfoRow('Branch Code', student.branchCode.isNotEmpty ? student.branchCode : 'SGPC-BRANCH-01'),
                _buildInfoRow('Enrollment Status', student.status, valueColor: AppTheme.accentGreen),
                _buildInfoRow('Governing Authority', loc['org_name']),
              ],
            ),

            const SizedBox(height: 16),

            // Institutional Enterprise Software License Key
            _buildSection(
              title: 'Institutional Enterprise Software License',
              icon: Icons.verified_user,
              items: [
                _buildInfoRow('License Key', AppConstants.licenseKey, valueColor: AppTheme.sgpcGold),
                _buildInfoRow('License Status', AppConstants.licenseStatus, valueColor: AppTheme.accentGreen),
                _buildInfoRow('Licensed Authority', AppConstants.licenseOrganization),
                _buildInfoRow('Device Environment', 'Android Universal Edition (All Screen Sizes)'),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSection({
    required String title,
    required IconData icon,
    required List<Widget> items,
  }) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppTheme.sgpcNavyCard,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: AppTheme.sgpcGold),
              const SizedBox(width: 8),
              Text(
                title,
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white),
              ),
            ],
          ),
          const SizedBox(height: 14),
          const Divider(color: Colors.white12),
          const SizedBox(height: 6),
          ...items,
        ],
      ),
    );
  }

  Widget _buildInfoRow(String label, String value, {Color? valueColor}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            flex: 2,
            child: Text(label, style: const TextStyle(fontSize: 12, color: Colors.white60)),
          ),
          Expanded(
            flex: 3,
            child: Text(
              value,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: valueColor ?? Colors.white,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
