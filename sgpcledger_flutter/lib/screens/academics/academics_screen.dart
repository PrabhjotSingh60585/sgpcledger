import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/academic.dart';
import '../../services/student_data_service.dart';

class AcademicsScreen extends StatefulWidget {
  final int initialTab;
  const AcademicsScreen({super.key, this.initialTab = 0});

  @override
  State<AcademicsScreen> createState() => _AcademicsScreenState();
}

class _AcademicsScreenState extends State<AcademicsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final _submissionController = TextEditingController();

  String _selectedSubjectFilter = 'All';
  int _selectedDayIndex = 1; // 1 = Monday

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this, initialIndex: widget.initialTab);
    _selectedDayIndex = DateTime.now().weekday.clamp(1, 6);
  }

  @override
  void dispose() {
    _tabController.dispose();
    _submissionController.dispose();
    super.dispose();
  }

  void _showSubmitHomeworkModal(Homework hw) {
    final data = Provider.of<StudentDataService>(context, listen: false);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.sgpcNavyCard,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(
          left: 20,
          right: 20,
          top: 24,
          bottom: MediaQuery.of(ctx).viewInsets.bottom + 24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Icon(Icons.upload_file, color: AppTheme.sgpcGold),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Submit: ${hw.subject}',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(hw.title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppTheme.sgpcGold)),
            const SizedBox(height: 16),
            TextField(
              controller: _submissionController,
              maxLines: 4,
              style: const TextStyle(color: Colors.white, fontSize: 13),
              decoration: const InputDecoration(
                hintText: 'Enter assignment answer, text notes, or drive file link...',
              ),
            ),
            const SizedBox(height: 20),
            ElevatedButton(
              onPressed: () {
                final txt = _submissionController.text.trim();
                if (txt.isEmpty) return;
                data.submitHomework(hw.id, txt);
                _submissionController.clear();
                Navigator.of(ctx).pop();
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Homework submitted successfully to Teacher!'),
                    backgroundColor: AppTheme.accentGreen,
                  ),
                );
              },
              child: const Text('Confirm & Submit Assignment'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final data = Provider.of<StudentDataService>(context);

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      body: Column(
        children: [
          Container(
            color: AppTheme.sgpcNavyDark,
            child: TabBar(
              controller: _tabController,
              indicatorColor: AppTheme.sgpcGold,
              labelColor: AppTheme.sgpcGold,
              unselectedLabelColor: Colors.white60,
              labelStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
              tabs: [
                Tab(icon: const Icon(Icons.assignment, size: 20), text: loc['tab_homework']),
                Tab(icon: const Icon(Icons.calendar_view_week, size: 20), text: loc['tab_timetable']),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                // Tab 1: Homework
                _buildHomeworkTab(data, loc),

                // Tab 2: Timetable
                _buildTimetableTab(data, loc),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildHomeworkTab(StudentDataService data, AppLocalization loc) {
    final subjects = ['All', ...data.homeworkList.map((h) => h.subject).toSet()];
    final filtered = _selectedSubjectFilter == 'All'
        ? data.homeworkList
        : data.homeworkList.where((h) => h.subject == _selectedSubjectFilter).toList();

    return Column(
      children: [
        // Subject Filter Bar
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            children: subjects.map((subj) {
              final isSel = _selectedSubjectFilter == subj;
              return Padding(
                padding: const EdgeInsets.only(right: 8),
                child: ChoiceChip(
                  label: Text(subj),
                  selected: isSel,
                  selectedColor: AppTheme.sgpcGold,
                  backgroundColor: AppTheme.sgpcNavyCard,
                  labelStyle: TextStyle(
                    fontSize: 12,
                    fontWeight: isSel ? FontWeight.bold : FontWeight.normal,
                    color: isSel ? Colors.black : Colors.white70,
                  ),
                  onSelected: (val) {
                    setState(() {
                      _selectedSubjectFilter = subj;
                    });
                  },
                ),
              );
            }).toList(),
          ),
        ),

        // Homework List
        Expanded(
          child: filtered.isEmpty
              ? const Center(
                  child: Text('No homework assigned for this subject', style: TextStyle(color: Colors.white54)),
                )
              : ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  itemCount: filtered.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (ctx, idx) {
                    final hw = filtered[idx];
                    Color statusColor = AppTheme.sgpcGold;
                    String statusText = loc['homework_status_pending'];
                    if (hw.status == 'submitted') {
                      statusColor = AppTheme.accentBlue;
                      statusText = loc['homework_status_submitted'];
                    } else if (hw.status == 'graded') {
                      statusColor = AppTheme.accentGreen;
                      statusText = loc['homework_status_graded'];
                    }

                    return Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppTheme.sgpcNavyCard,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: hw.isOverdue
                              ? AppTheme.accentRed.withValues(alpha: 0.5)
                              : Colors.white.withValues(alpha: 0.08),
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  hw.subject,
                                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                                ),
                              ),
                              const Spacer(),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                decoration: BoxDecoration(
                                  color: statusColor.withValues(alpha: 0.15),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  statusText,
                                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: statusColor),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            hw.title,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            hw.instructions,
                            style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.75)),
                          ),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              const Icon(Icons.event, size: 14, color: Colors.white54),
                              const SizedBox(width: 4),
                              Text(
                                '${loc['homework_due']}: ${hw.dueDate}',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: hw.isOverdue ? FontWeight.bold : FontWeight.normal,
                                  color: hw.isOverdue ? AppTheme.accentRed : Colors.white70,
                                ),
                              ),
                              const Spacer(),
                              if (hw.marksObtained != null)
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                  decoration: BoxDecoration(
                                    color: AppTheme.accentGreen.withValues(alpha: 0.2),
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: Text(
                                    'Score: ${hw.marksObtained}/${hw.maxMarks ?? 10}',
                                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.accentGreen),
                                  ),
                                )
                              else if (hw.status == 'pending')
                                TextButton.icon(
                                  onPressed: () => _showSubmitHomeworkModal(hw),
                                  icon: const Icon(Icons.file_upload, size: 14, color: AppTheme.sgpcGold),
                                  label: Text(
                                    loc['btn_submit_work'],
                                    style: const TextStyle(color: AppTheme.sgpcGold, fontSize: 12, fontWeight: FontWeight.bold),
                                  ),
                                ),
                            ],
                          ),
                          if (hw.teacherFeedback != null && hw.teacherFeedback!.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.04),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Row(
                                children: [
                                  const Icon(Icons.rate_review, size: 14, color: AppTheme.sgpcGold),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      '${loc['teacher_remarks']}: ${hw.teacherFeedback}',
                                      style: const TextStyle(fontSize: 11, fontStyle: FontStyle.italic, color: Colors.white70),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }

  Widget _buildTimetableTab(StudentDataService data, AppLocalization loc) {
    final days = [
      {'name': loc['day_monday'], 'idx': 1},
      {'name': loc['day_tuesday'], 'idx': 2},
      {'name': loc['day_wednesday'], 'idx': 3},
      {'name': loc['day_thursday'], 'idx': 4},
      {'name': loc['day_friday'], 'idx': 5},
      {'name': loc['day_saturday'], 'idx': 6},
    ];

    return Column(
      children: [
        // Day selector row
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: days.map((d) {
              final isSel = _selectedDayIndex == d['idx'];
              return InkWell(
                onTap: () {
                  setState(() {
                    _selectedDayIndex = d['idx'] as int;
                  });
                },
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: isSel ? AppTheme.sgpcGold : AppTheme.sgpcNavyCard,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: isSel ? AppTheme.sgpcGold : Colors.white12,
                    ),
                  ),
                  child: Text(
                    d['name'].toString(),
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.bold,
                      color: isSel ? Colors.black : Colors.white70,
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ),

        // Timetable Slots List
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            itemCount: data.timetableSlots.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (ctx, idx) {
              final slot = data.timetableSlots[idx];
              return Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppTheme.sgpcNavyCard,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.06)),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Center(
                        child: Text(
                          'P${slot.periodNumber}',
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.bold,
                            color: AppTheme.sgpcGold,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            slot.subject,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            '${slot.teacher} • Room ${slot.room}',
                            style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.6)),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.05),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '${slot.startTime}\n${slot.endTime}',
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Colors.white70),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
