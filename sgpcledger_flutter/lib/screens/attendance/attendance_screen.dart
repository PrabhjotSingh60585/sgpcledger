import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/attendance.dart';
import '../../services/auth_service.dart';
import '../../services/student_data_service.dart';

class AttendanceScreen extends StatefulWidget {
  final bool openLeaveDialog;
  const AttendanceScreen({super.key, this.openLeaveDialog = false});

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  final _reasonController = TextEditingController();
  DateTime _startDate = DateTime.now();
  DateTime _endDate = DateTime.now().add(const Duration(days: 1));

  @override
  void initState() {
    super.initState();
    if (widget.openLeaveDialog) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _showApplyLeaveModal();
      });
    }
  }

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  void _showApplyLeaveModal() {
    final loc = Provider.of<AppLocalization>(context, listen: false);
    final auth = Provider.of<AuthService>(context, listen: false);
    final data = Provider.of<StudentDataService>(context, listen: false);

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.sgpcNavyCard,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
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
                  const Icon(Icons.edit_calendar, color: AppTheme.sgpcGold),
                  const SizedBox(width: 12),
                  Text(
                    loc['apply_leave'],
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              // Date Range Row
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(loc['leave_from'], style: const TextStyle(fontSize: 12, color: Colors.white70)),
                        const SizedBox(height: 6),
                        InkWell(
                          onTap: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: _startDate,
                              firstDate: DateTime.now().subtract(const Duration(days: 7)),
                              lastDate: DateTime.now().add(const Duration(days: 60)),
                            );
                            if (picked != null) {
                              setModalState(() => _startDate = picked);
                            }
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.05),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: Colors.white12),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.calendar_today, size: 16, color: AppTheme.sgpcGold),
                                const SizedBox(width: 8),
                                Text(
                                  DateFormat('dd MMM yyyy').format(_startDate),
                                  style: const TextStyle(color: Colors.white, fontSize: 13),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(loc['leave_to'], style: const TextStyle(fontSize: 12, color: Colors.white70)),
                        const SizedBox(height: 6),
                        InkWell(
                          onTap: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: _endDate,
                              firstDate: _startDate,
                              lastDate: DateTime.now().add(const Duration(days: 60)),
                            );
                            if (picked != null) {
                              setModalState(() => _endDate = picked);
                            }
                          },
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.05),
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: Colors.white12),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.calendar_today, size: 16, color: AppTheme.sgpcGold),
                                const SizedBox(width: 8),
                                Text(
                                  DateFormat('dd MMM yyyy').format(_endDate),
                                  style: const TextStyle(color: Colors.white, fontSize: 13),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(loc['leave_reason'], style: const TextStyle(fontSize: 12, color: Colors.white70)),
              const SizedBox(height: 6),
              TextField(
                controller: _reasonController,
                maxLines: 3,
                style: const TextStyle(color: Colors.white, fontSize: 14),
                decoration: InputDecoration(
                  hintText: 'e.g. Health appointment or family function...',
                  hintStyle: TextStyle(color: Colors.white.withValues(alpha: 0.3)),
                ),
              ),
              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: () async {
                  final reason = _reasonController.text.trim();
                  if (reason.isEmpty || auth.currentStudent == null) return;
                  Navigator.of(ctx).pop();
                  await data.submitLeaveRequest(
                    student: auth.currentStudent!,
                    reason: reason,
                    startDate: _startDate.toIso8601String().substring(0, 10),
                    endDate: _endDate.toIso8601String().substring(0, 10),
                  );
                  _reasonController.clear();
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Leave application submitted to Class Teacher!'),
                        backgroundColor: AppTheme.accentGreen,
                      ),
                    );
                  }
                },
                child: Text(loc['btn_submit_leave']),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final data = Provider.of<StudentDataService>(context);
    final stats = data.attendanceStats;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // 1. Attendance Overview Card
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppTheme.sgpcNavyCard,
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(loc['attendance_title'], style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white)),
                        const SizedBox(height: 2),
                        const Text('Academic Term 2026-27', style: TextStyle(fontSize: 12, color: AppTheme.sgpcGold)),
                      ],
                    ),
                    ElevatedButton.icon(
                      onPressed: _showApplyLeaveModal,
                      icon: const Icon(Icons.add, size: 16),
                      label: Text(loc['apply_leave']),
                      style: ElevatedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 20),
                Row(
                  children: [
                    Expanded(
                      child: _buildStatTile(
                        label: loc['working_days'],
                        value: '${stats?.totalWorkingDays ?? 0}',
                        color: Colors.white,
                      ),
                    ),
                    Expanded(
                      child: _buildStatTile(
                        label: loc['days_present'],
                        value: '${stats?.daysPresent ?? 0}',
                        color: AppTheme.accentGreen,
                      ),
                    ),
                    Expanded(
                      child: _buildStatTile(
                        label: loc['days_absent'],
                        value: '${stats?.daysAbsent ?? 0}',
                        color: AppTheme.accentRed,
                      ),
                    ),
                    Expanded(
                      child: _buildStatTile(
                        label: loc['attendance_rate'],
                        value: '${(stats?.percentage ?? 0).toStringAsFixed(0)}%',
                        color: (stats?.percentage ?? 0) >= 75 ? AppTheme.accentGreen : AppTheme.sgpcGold,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 24),

          // 2. Monthly Attendance Grid
          Text(
            loc['monthly_calendar'],
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
          ),
          const SizedBox(height: 12),

          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.sgpcNavyCard,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Column(
              children: [
                // Legend
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    _buildLegendItem('Present', AppTheme.accentGreen),
                    _buildLegendItem('Absent', AppTheme.accentRed),
                    _buildLegendItem('Late', AppTheme.sgpcGold),
                    _buildLegendItem('Holiday', AppTheme.accentBlue),
                  ],
                ),
                const SizedBox(height: 16),
                const Divider(color: Colors.white12),
                const SizedBox(height: 12),

                // Days Wrap
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: data.attendanceDays.map((day) {
                    Color badgeColor;
                    String label;
                    switch (day.status) {
                      case AttendanceStatus.present:
                        badgeColor = AppTheme.accentGreen;
                        label = 'P';
                        break;
                      case AttendanceStatus.absent:
                        badgeColor = AppTheme.accentRed;
                        label = 'A';
                        break;
                      case AttendanceStatus.late:
                        badgeColor = AppTheme.sgpcGold;
                        label = 'L';
                        break;
                      case AttendanceStatus.holiday:
                        badgeColor = AppTheme.accentBlue;
                        label = 'H';
                        break;
                      case AttendanceStatus.leave:
                        badgeColor = AppTheme.accentPurple;
                        label = 'Lv';
                        break;
                    }

                    return Tooltip(
                      message: '${DateFormat('dd MMM').format(day.date)}: ${day.status.name.toUpperCase()} ${day.remarks}',
                      child: Container(
                        width: 42,
                        height: 48,
                        decoration: BoxDecoration(
                          color: badgeColor.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: badgeColor.withValues(alpha: 0.4)),
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(
                              '${day.date.day}',
                              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white),
                            ),
                            Text(
                              label,
                              style: TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: badgeColor),
                            ),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ],
            ),
          ),

          const SizedBox(height: 24),

          // 3. Leave Application History
          Text(
            loc['leave_history'],
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
          ),
          const SizedBox(height: 12),

          if (data.leaveRequests.isEmpty)
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: AppTheme.sgpcNavyCard,
                borderRadius: BorderRadius.circular(18),
              ),
              child: const Center(
                child: Text('No leave applications recorded', style: TextStyle(color: Colors.white54)),
              ),
            )
          else
            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: data.leaveRequests.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (ctx, idx) {
                final req = data.leaveRequests[idx];
                Color statusColor = AppTheme.sgpcGold;
                if (req.status == 'Approved') statusColor = AppTheme.accentGreen;
                if (req.status == 'Rejected') statusColor = AppTheme.accentRed;

                return Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppTheme.sgpcNavyCard,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.06)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            '${req.startDate} to ${req.endDate}',
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.white),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                            decoration: BoxDecoration(
                              color: statusColor.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              req.status,
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: statusColor),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(req.reason, style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.8))),
                      if (req.reviewerRemarks.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Text(
                          'Remarks: ${req.reviewerRemarks}',
                          style: TextStyle(fontSize: 11, fontStyle: FontStyle.italic, color: Colors.white.withValues(alpha: 0.5)),
                        ),
                      ],
                    ],
                  ),
                );
              },
            ),
        ],
      ),
    );
  }

  Widget _buildLegendItem(String label, Color color) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Text(label, style: const TextStyle(fontSize: 11, color: Colors.white70)),
      ],
    );
  }

  Widget _buildStatTile({required String label, required String value, required Color color}) {
    return Column(
      children: [
        Text(value, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900, color: color)),
        const SizedBox(height: 2),
        Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: Colors.white60)),
      ],
    );
  }
}
