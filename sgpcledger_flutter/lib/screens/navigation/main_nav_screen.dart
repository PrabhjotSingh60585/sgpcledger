import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/student.dart';
import '../../services/auth_service.dart';
import '../../services/student_data_service.dart';
import '../dashboard/student_dashboard_screen.dart';
import '../academics/academics_screen.dart';
import '../fees/fees_screen.dart';
import '../attendance/attendance_screen.dart';
import '../more/more_screen.dart';

class MainNavScreen extends StatefulWidget {
  const MainNavScreen({super.key});

  @override
  State<MainNavScreen> createState() => _MainNavScreenState();
}

class _MainNavScreenState extends State<MainNavScreen> {
  int _currentIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadInitialData();
    });
  }

  void _loadInitialData() {
    final auth = Provider.of<AuthService>(context, listen: false);
    final data = Provider.of<StudentDataService>(context, listen: false);
    if (auth.currentStudent != null) {
      data.loadAllStudentData(auth.currentStudent!);
    }
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final auth = Provider.of<AuthService>(context);
    final data = Provider.of<StudentDataService>(context);
    final student = auth.currentStudent;

    final List<Widget> screens = [
      const StudentDashboardScreen(),
      const AcademicsScreen(),
      const FeesScreen(),
      const AttendanceScreen(),
      const MoreScreen(),
    ];

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      appBar: AppBar(
        backgroundColor: AppTheme.sgpcNavyDark,
        elevation: 0,
        titleSpacing: 16,
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.3)),
              ),
              child: const Icon(Icons.school, color: AppTheme.sgpcGold, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    student?.branchName ?? loc['app_title'],
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                  Text(
                    '${student?.className ?? 'Class'} • ${student?.name ?? 'Student'}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      color: Colors.white.withValues(alpha: 0.6),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        actions: [
          // Sibling Child Switcher Dropdown (Parent Mode)
          if (auth.hasSiblings)
            PopupMenuButton<Student>(
              icon: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: AppTheme.sgpcNavyCard,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.4)),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.family_restroom, size: 16, color: AppTheme.sgpcGold),
                    const SizedBox(width: 6),
                    Text(
                      student?.name.split(' ').first ?? 'Child',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                    const Icon(Icons.arrow_drop_down, size: 18, color: AppTheme.sgpcGold),
                  ],
                ),
              ),
              color: AppTheme.sgpcNavyCard,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              onSelected: (selected) {
                auth.switchActiveStudent(selected);
                data.loadAllStudentData(selected);
              },
              itemBuilder: (ctx) => auth.siblingStudents.map((sib) {
                final isSelected = sib.id == student?.id;
                return PopupMenuItem<Student>(
                  value: sib,
                  child: Row(
                    children: [
                      Icon(
                        isSelected ? Icons.check_circle : Icons.person_outline,
                        color: isSelected ? AppTheme.sgpcGold : Colors.white60,
                        size: 18,
                      ),
                      const SizedBox(width: 10),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            sib.name,
                            style: TextStyle(
                              fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                              color: Colors.white,
                              fontSize: 13,
                            ),
                          ),
                          Text(
                            '${sib.className} (${sib.admissionNo})',
                            style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.5)),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),

          // Bilingual Language Toggle
          IconButton(
            icon: Container(
              padding: const EdgeInsets.all(6),
              decoration: BoxDecoration(
                color: AppTheme.sgpcGold.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                loc.isPunjabi ? 'EN' : 'ਪੰ',
                style: const TextStyle(
                  color: AppTheme.sgpcGold,
                  fontWeight: FontWeight.bold,
                  fontSize: 12,
                ),
              ),
            ),
            tooltip: loc['language_toggle'],
            onPressed: () => loc.toggleLanguage(),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: screens[_currentIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _currentIndex,
        onDestinationSelected: (index) {
          setState(() {
            _currentIndex = index;
          });
        },
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            selectedIcon: const Icon(Icons.home, color: AppTheme.sgpcGold),
            label: loc['nav_home'],
          ),
          NavigationDestination(
            icon: const Icon(Icons.auto_stories_outlined),
            selectedIcon: const Icon(Icons.auto_stories, color: AppTheme.sgpcGold),
            label: loc['nav_academics'],
          ),
          NavigationDestination(
            icon: const Icon(Icons.account_balance_wallet_outlined),
            selectedIcon: const Icon(Icons.account_balance_wallet, color: AppTheme.sgpcGold),
            label: loc['nav_fees'],
          ),
          NavigationDestination(
            icon: const Icon(Icons.calendar_today_outlined),
            selectedIcon: const Icon(Icons.calendar_today, color: AppTheme.sgpcGold),
            label: loc['nav_attendance'],
          ),
          NavigationDestination(
            icon: Badge(
              isLabelVisible: data.unreadNoticesCount > 0,
              label: Text('${data.unreadNoticesCount}'),
              child: const Icon(Icons.grid_view_outlined),
            ),
            selectedIcon: const Icon(Icons.grid_view, color: AppTheme.sgpcGold),
            label: loc['nav_more'],
          ),
        ],
      ),
    );
  }
}
