import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_constants.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../services/auth_service.dart';
import '../auth/login_screen.dart';
import '../profile/student_profile_screen.dart';
import '../academics/exams_screen.dart';
import '../notices/notices_screen.dart';
import '../learning/learning_screen.dart';
import '../transport/transport_screen.dart';
import '../grievance/grievance_screen.dart';

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  void _showSignOutDialog(BuildContext context, AuthService auth, AppLocalization loc) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.sgpcNavyCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Row(
          children: [
            const Icon(Icons.logout, color: AppTheme.accentRed),
            const SizedBox(width: 12),
            Text(loc['logout'], style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.white)),
          ],
        ),
        content: Text(
          loc['logout_confirm'],
          style: const TextStyle(color: Colors.white70, fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel', style: TextStyle(color: Colors.white60)),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.accentRed, foregroundColor: Colors.white),
            onPressed: () async {
              Navigator.of(ctx).pop();
              await auth.signOut();
              if (context.mounted) {
                Navigator.of(context).pushAndRemoveUntil(
                  MaterialPageRoute(builder: (_) => const LoginScreen()),
                  (route) => false,
                );
              }
            },
            child: Text(loc['logout']),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final auth = Provider.of<AuthService>(context);
    final student = auth.currentStudent;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // 1. Profile Banner Tile
          InkWell(
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => const StudentProfileScreen()),
              );
            },
            borderRadius: BorderRadius.circular(22),
            child: Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF132A4A), Color(0xFF0A1828)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.3)),
              ),
              child: Row(
                children: [
                  Container(
                    width: 54,
                    height: 54,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: AppTheme.sgpcGold, width: 2),
                      color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                    ),
                    child: Center(
                      child: Text(
                        student?.name.isNotEmpty == true ? student!.name[0] : 'S',
                        style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          student?.name ?? 'Student',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${student?.className ?? 'Class'} • ${student?.branchName ?? 'Branch'}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.6)),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: AppTheme.sgpcGold),
                ],
              ),
            ),
          ),

          const SizedBox(height: 20),

          // 2. Academic Services Section
          const Text(
            'Academic & Student Services',
            style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white70),
          ),
          const SizedBox(height: 10),

          Container(
            decoration: BoxDecoration(
              color: AppTheme.sgpcNavyCard,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Column(
              children: [
                _buildMenuRow(
                  context,
                  icon: Icons.assignment_turned_in_outlined,
                  title: loc['exams_title'],
                  subtitle: 'Published term results & official report cards',
                  iconColor: AppTheme.accentGreen,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const ExamsScreen()),
                  ),
                ),
                const Divider(color: Colors.white12, height: 1),
                _buildMenuRow(
                  context,
                  icon: Icons.campaign_outlined,
                  title: loc['notices_title'],
                  subtitle: 'School announcements, circulars & holidays',
                  iconColor: AppTheme.sgpcGold,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const NoticesScreen()),
                  ),
                ),
                const Divider(color: Colors.white12, height: 1),
                _buildMenuRow(
                  context,
                  icon: Icons.menu_book_outlined,
                  title: loc['learning_title'],
                  subtitle: 'Subject study notes & teacher doubt queries',
                  iconColor: AppTheme.accentBlue,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const LearningScreen()),
                  ),
                ),
                const Divider(color: Colors.white12, height: 1),
                _buildMenuRow(
                  context,
                  icon: Icons.directions_bus_outlined,
                  title: loc['transport_title'],
                  subtitle: 'Bus route, timings & driver contact',
                  iconColor: AppTheme.sgpcGoldLight,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const TransportScreen()),
                  ),
                ),
                const Divider(color: Colors.white12, height: 1),
                _buildMenuRow(
                  context,
                  icon: Icons.support_agent_outlined,
                  title: loc['helpdesk_title'],
                  subtitle: 'Register student queries & school helpdesk',
                  iconColor: AppTheme.accentPurple,
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const GrievanceScreen()),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 20),

          // 3. Settings & Preferences
          const Text(
            'App Settings & Preferences',
            style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white70),
          ),
          const SizedBox(height: 10),

          Container(
            decoration: BoxDecoration(
              color: AppTheme.sgpcNavyCard,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Column(
              children: [
                // Language Switch
                ListTile(
                  leading: const Icon(Icons.language, color: AppTheme.sgpcGold),
                  title: const Text('App Language / ਭਾਸ਼ਾ', style: TextStyle(color: Colors.white, fontSize: 14)),
                  subtitle: Text(loc.isPunjabi ? 'ਪੰਜਾਬੀ (ਗੁਰਮੁਖੀ)' : 'English', style: const TextStyle(color: Colors.white60, fontSize: 12)),
                  trailing: Switch(
                    activeTrackColor: AppTheme.sgpcGold,
                    value: loc.isPunjabi,
                    onChanged: (val) => loc.toggleLanguage(),
                  ),
                ),
                const Divider(color: Colors.white12, height: 1),
                // Biometrics
                ListTile(
                  leading: const Icon(Icons.fingerprint, color: AppTheme.sgpcGold),
                  title: Text(loc['biometric_unlock'], style: const TextStyle(color: Colors.white, fontSize: 14)),
                  subtitle: const Text('Quick authentication using device sensors', style: TextStyle(color: Colors.white60, fontSize: 12)),
                  trailing: Switch(
                    activeTrackColor: AppTheme.sgpcGold,
                    value: auth.isBiometricEnabled,
                    onChanged: (val) => auth.setBiometricEnabled(val),
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 24),

          // 4. Sign Out Button
          OutlinedButton.icon(
            onPressed: () => _showSignOutDialog(context, auth, loc),
            icon: const Icon(Icons.logout, color: AppTheme.accentRed, size: 18),
            label: Text(loc['logout'], style: const TextStyle(color: AppTheme.accentRed, fontWeight: FontWeight.bold)),
            style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 16),
              side: const BorderSide(color: AppTheme.accentRed),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
          ),

          const SizedBox(height: 24),

          // Institutional Footer
          Center(
            child: Column(
              children: [
                const Text(
                  AppConstants.appName,
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white60),
                ),
                const SizedBox(height: 2),
                Text(
                  '${AppConstants.organizationName} • Version ${AppConstants.appVersion}',
                  style: TextStyle(fontSize: 10, color: Colors.white.withValues(alpha: 0.4)),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMenuRow(
    BuildContext context, {
    required IconData icon,
    required String title,
    required String subtitle,
    required Color iconColor,
    required VoidCallback onTap,
  }) {
    return ListTile(
      onTap: onTap,
      leading: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: iconColor.withValues(alpha: 0.15),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Icon(icon, color: iconColor, size: 20),
      ),
      title: Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 14)),
      subtitle: Text(subtitle, style: TextStyle(color: Colors.white.withValues(alpha: 0.5), fontSize: 11)),
      trailing: const Icon(Icons.chevron_right, color: Colors.white38, size: 20),
    );
  }
}
