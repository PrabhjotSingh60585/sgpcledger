import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/app_constants.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../services/auth_service.dart';
import '../../services/student_data_service.dart';
import '../fees/fees_screen.dart';
import '../attendance/attendance_screen.dart';
import '../academics/academics_screen.dart';
import '../academics/exams_screen.dart';
import '../learning/learning_screen.dart';
import '../transport/transport_screen.dart';
import '../notices/notices_screen.dart';
import '../grievance/grievance_screen.dart';
import '../profile/student_profile_screen.dart';

class StudentDashboardScreen extends StatelessWidget {
  const StudentDashboardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final auth = Provider.of<AuthService>(context);
    final data = Provider.of<StudentDataService>(context);
    final student = auth.currentStudent;

    final inrFormatter = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);

    return RefreshIndicator(
      color: AppTheme.sgpcGold,
      backgroundColor: AppTheme.sgpcNavyCard,
      onRefresh: () async {
        if (student != null) {
          await data.loadAllStudentData(student);
        }
      },
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // 0. Institutional Enterprise License Bar
            Container(
              margin: const EdgeInsets.only(bottom: 14),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF1E293B), Color(0xFF0F172A)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.35)),
              ),
              child: Row(
                children: [
                  const Icon(Icons.verified, color: AppTheme.sgpcGold, size: 18),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'SGPC Verified Educational License',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                        Text(
                          'KEY: ${AppConstants.licenseKey}',
                          style: TextStyle(
                            fontSize: 9,
                            fontFamily: 'monospace',
                            fontWeight: FontWeight.w600,
                            color: AppTheme.sgpcGold.withValues(alpha: 0.9),
                            letterSpacing: 0.5,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppTheme.accentGreen.withValues(alpha: 0.2),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: AppTheme.accentGreen.withValues(alpha: 0.5)),
                    ),
                    child: const Text(
                      'ACTIVE',
                      style: TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.bold,
                        color: AppTheme.accentGreen,
                        letterSpacing: 0.5,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // 1. Student Identity Header Card
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF0F2A4A), Color(0xFF061524)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.3)),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.25),
                    blurRadius: 15,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              child: Row(
                children: [
                  // Student Avatar
                  Container(
                    width: 68,
                    height: 68,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: AppTheme.sgpcGold, width: 2),
                      color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                    ),
                    child: Center(
                      child: Text(
                        student?.name.isNotEmpty == true ? student!.name[0] : 'S',
                        style: const TextStyle(
                          fontSize: 28,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.sgpcGold,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 16),
                  // Student Details
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                student?.name ?? 'Student',
                                style: const TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: AppTheme.accentGreen.withValues(alpha: 0.2),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                loc['session'],
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.accentGreen,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${loc['admission_no']}: ${student?.admissionNo ?? '—'}',
                          style: TextStyle(
                            fontSize: 12,
                            color: Colors.white.withValues(alpha: 0.7),
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${student?.className ?? 'Class'} • ${loc['roll_no']}: ${student?.rollNo.isNotEmpty == true ? student!.rollNo : '—'}',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.sgpcGold,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // 2. Fee Alert / Clearance Banner
            if (data.feeLedger != null) ...[
              if (data.feeLedger!.outstandingBalance > 0)
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppTheme.accentRed.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppTheme.accentRed.withValues(alpha: 0.3)),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppTheme.accentRed.withValues(alpha: 0.2),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.warning_amber_rounded, color: AppTheme.accentRed, size: 24),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              loc['pending_fee_alert'],
                              style: const TextStyle(fontSize: 12, color: Colors.white70),
                            ),
                            Text(
                              inrFormatter.format(data.feeLedger!.outstandingBalance),
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      ),
                      ElevatedButton(
                        onPressed: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const FeesScreen(initialTab: 1)),
                          );
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.sgpcGold,
                          foregroundColor: Colors.black,
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                        child: Text(loc['btn_pay_now']),
                      ),
                    ],
                  ),
                )
              else
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppTheme.accentGreen.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppTheme.accentGreen.withValues(alpha: 0.3)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.check_circle, color: AppTheme.accentGreen, size: 24),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          loc['no_fee_due'],
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const FeesScreen(initialTab: 2)),
                          );
                        },
                        child: Text(
                          loc['tab_receipts'],
                          style: const TextStyle(color: AppTheme.sgpcGold, fontWeight: FontWeight.bold),
                        ),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 16),
            ],

            // 3. Academic & Campus Operations Grid
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Academic & Campus Modules',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: const Text(
                    'All Unlocked',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.bold,
                      color: AppTheme.sgpcGold,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),

            GridView.count(
              crossAxisCount: MediaQuery.of(context).size.width > 600 ? 4 : 2,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              childAspectRatio: MediaQuery.of(context).size.width > 600 ? 1.6 : 1.35,
              children: [
                _buildModuleTile(
                  context,
                  title: 'Timetable',
                  subtitle: 'Daily Schedule',
                  icon: Icons.calendar_view_week,
                  color: AppTheme.sgpcGold,
                  badge: '${data.timetableSlots.length} Classes',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const AcademicsScreen(initialTab: 1)),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Homework & Diary',
                  subtitle: 'Teacher Notes',
                  icon: Icons.assignment_outlined,
                  color: AppTheme.accentBlue,
                  badge: '${data.homeworkList.where((h) => h.status == "pending").length} Pending',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const AcademicsScreen(initialTab: 0)),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Exams & Results',
                  subtitle: 'Report Card',
                  icon: Icons.fact_check_outlined,
                  color: AppTheme.accentGreen,
                  badge: '${data.reportCards.length} Terms',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const ExamsScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Attendance',
                  subtitle: 'Leave Requests',
                  icon: Icons.how_to_reg_outlined,
                  color: AppTheme.accentTeal,
                  badge: '${(data.attendanceStats?.percentage ?? 88.0).toStringAsFixed(0)}%',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const AttendanceScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Fee Ledger',
                  subtitle: 'Receipts & Dues',
                  icon: Icons.account_balance_wallet_outlined,
                  color: AppTheme.sgpcGold,
                  badge: data.feeLedger != null && data.feeLedger!.outstandingBalance > 0
                      ? '₹${data.feeLedger!.outstandingBalance.toInt()}'
                      : 'Cleared',
                  badgeColor: data.feeLedger != null && data.feeLedger!.outstandingBalance > 0
                      ? AppTheme.accentRed
                      : AppTheme.accentGreen,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const FeesScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'E-Learning',
                  subtitle: 'Notes & Materials',
                  icon: Icons.menu_book_outlined,
                  color: AppTheme.accentPurple,
                  badge: 'Courseware',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const LearningScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Transport / Bus',
                  subtitle: 'Route & Van Pass',
                  icon: Icons.directions_bus_outlined,
                  color: AppTheme.accentOrange,
                  badge: 'Active Route',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const TransportScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Student ID Card',
                  subtitle: 'Digital Dossier',
                  icon: Icons.badge_outlined,
                  color: AppTheme.accentIndigo,
                  badge: student?.admissionNo ?? 'Verified',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const StudentProfileScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Circulars & Notices',
                  subtitle: 'School News',
                  icon: Icons.campaign_outlined,
                  color: AppTheme.sgpcGold,
                  badge: '${data.notices.length} Alerts',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const NoticesScreen()),
                  ),
                ),
                _buildModuleTile(
                  context,
                  title: 'Student Grievance',
                  subtitle: 'Helpdesk & Support',
                  icon: Icons.support_agent_outlined,
                  color: AppTheme.accentRed,
                  badge: 'Support',
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const GrievanceScreen()),
                  ),
                ),
              ],
            ),

            const SizedBox(height: 20),

            // 4. Live Attendance Status Card
            Container(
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
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        loc['attendance_summary'],
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppTheme.accentGreen.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.fingerprint, size: 14, color: AppTheme.accentGreen),
                            const SizedBox(width: 4),
                            Text(
                              loc['present_today'],
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: AppTheme.accentGreen,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      // Circular percentage gauge
                      Stack(
                        alignment: Alignment.center,
                        children: [
                          SizedBox(
                            width: 60,
                            height: 60,
                            child: CircularProgressIndicator(
                              value: (data.attendanceStats?.percentage ?? 88.0) / 100,
                              strokeWidth: 6,
                              backgroundColor: Colors.white12,
                              color: (data.attendanceStats?.percentage ?? 88.0) >= 75
                                  ? AppTheme.accentGreen
                                  : AppTheme.accentRed,
                            ),
                          ),
                          Text(
                            '${(data.attendanceStats?.percentage ?? 88.0).toStringAsFixed(0)}%',
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.bold,
                              color: Colors.white,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(width: 18),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _buildStatRow(
                              loc['working_days'],
                              '${data.attendanceStats?.totalWorkingDays ?? 24}',
                            ),
                            const SizedBox(height: 4),
                            _buildStatRow(
                              loc['days_present'],
                              '${data.attendanceStats?.daysPresent ?? 22}',
                              color: AppTheme.accentGreen,
                            ),
                            const SizedBox(height: 4),
                            _buildStatRow(
                              loc['days_absent'],
                              '${data.attendanceStats?.daysAbsent ?? 1}',
                              color: AppTheme.accentRed,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            const SizedBox(height: 20),

            // 5. Today's Timetable Preview
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  loc['todays_classes'],
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                ),
                TextButton(
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const AcademicsScreen(initialTab: 1)),
                    );
                  },
                  child: Text(
                    loc['tab_timetable'],
                    style: const TextStyle(color: AppTheme.sgpcGold, fontSize: 13),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),

            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: data.timetableSlots.take(3).length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (ctx, idx) {
                final slot = data.timetableSlots[idx];
                return Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: AppTheme.sgpcNavyCard,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.05)),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                        decoration: BoxDecoration(
                          color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          'P${slot.periodNumber}',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.sgpcGold,
                          ),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              slot.subject,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                            Text(
                              '${slot.teacher} • ${slot.room}',
                              style: TextStyle(
                                fontSize: 12,
                                color: Colors.white.withValues(alpha: 0.6),
                              ),
                            ),
                          ],
                        ),
                      ),
                      Text(
                        slot.startTime,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: Colors.white.withValues(alpha: 0.8),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),

            const SizedBox(height: 20),

            // 6. Recent School Announcements
            Text(
              loc['recent_notices'],
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: Colors.white,
              ),
            ),
            const SizedBox(height: 8),

            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: data.notices.take(2).length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (ctx, idx) {
                final notice = data.notices[idx];
                return Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppTheme.sgpcNavyCard,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: notice.isImportant
                          ? AppTheme.sgpcGold.withValues(alpha: 0.4)
                          : Colors.white.withValues(alpha: 0.05),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          if (notice.isImportant) ...[
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppTheme.sgpcGoldContainer,
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: const Text(
                                'URGENT',
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.bold,
                                  color: AppTheme.sgpcGold,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                          ],
                          Expanded(
                            child: Text(
                              notice.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                          ),
                          Text(
                            notice.date,
                            style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.5)),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        notice.content,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.7)),
                      ),
                    ],
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildModuleTile(
    BuildContext context, {
    required String title,
    required String subtitle,
    required IconData icon,
    required Color color,
    required String badge,
    Color? badgeColor,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppTheme.sgpcNavyCard,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.15),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: color.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(icon, color: color, size: 22),
                ),
                Flexible(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
                    decoration: BoxDecoration(
                      color: (badgeColor ?? color).withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      badge,
                      style: TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.bold,
                        color: badgeColor ?? color,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ),
              ],
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.bold,
                    color: Colors.white,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: TextStyle(
                    fontSize: 10,
                    color: Colors.white.withValues(alpha: 0.6),
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStatRow(String label, String value, {Color color = Colors.white}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 12, color: Colors.white60),
        ),
        Text(
          value,
          style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: color),
        ),
      ],
    );
  }
}
