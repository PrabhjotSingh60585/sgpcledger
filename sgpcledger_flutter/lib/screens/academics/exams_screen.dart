import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/academic.dart';
import '../../services/student_data_service.dart';

class ExamsScreen extends StatelessWidget {
  const ExamsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final data = Provider.of<StudentDataService>(context);
    final reports = data.reportCards;

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      appBar: AppBar(
        backgroundColor: AppTheme.sgpcNavyDark,
        title: Text(loc['exams_title'], style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: Colors.white)),
        elevation: 0,
      ),
      body: reports.isEmpty
          ? const Center(
              child: Text('No examination report cards published yet', style: TextStyle(color: Colors.white54)),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: reports.length,
              separatorBuilder: (_, __) => const SizedBox(height: 16),
              itemBuilder: (ctx, idx) {
                final report = reports[idx];
                return _buildReportCard(context, report, loc);
              },
            ),
    );
  }

  Widget _buildReportCard(BuildContext context, ExamReportCard report, AppLocalization loc) {
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.sgpcNavyCard,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header Banner
          Container(
            padding: const EdgeInsets.all(20),
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [Color(0xFF1E3A5F), Color(0xFF0F233A)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        report.examName,
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${report.term} • ${report.academicYear}',
                        style: const TextStyle(fontSize: 12, color: AppTheme.sgpcGold),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                  decoration: BoxDecoration(
                    color: AppTheme.accentGreen.withValues(alpha: 0.2),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppTheme.accentGreen),
                  ),
                  child: Column(
                    children: [
                      Text(
                        report.overallGrade,
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppTheme.accentGreen),
                      ),
                      Text(
                        '${report.percentage.toStringAsFixed(1)}%',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white70),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),

          // Subject Marks List
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Table Header
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                  child: Row(
                    children: [
                      const Expanded(flex: 3, child: Text('Subject', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.white60))),
                      Expanded(flex: 2, child: Text(loc['max_marks'], textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: Colors.white60))),
                      Expanded(flex: 2, child: Text(loc['marks_obtained'], textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: Colors.white60))),
                      Expanded(flex: 1, child: Text(loc['grade'], textAlign: TextAlign.end, style: const TextStyle(fontSize: 11, color: Colors.white60))),
                    ],
                  ),
                ),
                const Divider(color: Colors.white12),

                // Rows
                ...report.subjects.map((sub) => Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                  child: Row(
                    children: [
                      Expanded(
                        flex: 3,
                        child: Text(sub.subject, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Colors.white)),
                      ),
                      Expanded(
                        flex: 2,
                        child: Text('${sub.maxMarks.toInt()}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: Colors.white70)),
                      ),
                      Expanded(
                        flex: 2,
                        child: Text('${sub.marksObtained.toInt()}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.white)),
                      ),
                      Expanded(
                        flex: 1,
                        child: Text(sub.grade, textAlign: TextAlign.end, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold)),
                      ),
                    ],
                  ),
                )),

                const Divider(color: Colors.white12),

                // Total Summary Row
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
                  child: Row(
                    children: [
                      const Expanded(flex: 3, child: Text('Total Aggregate', style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold))),
                      Expanded(flex: 2, child: Text('${report.totalMaxMarks.toInt()}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.white))),
                      Expanded(flex: 2, child: Text('${report.totalObtainedMarks.toInt()}', textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.accentGreen))),
                      Expanded(flex: 1, child: Text(report.overallGrade, textAlign: TextAlign.end, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.accentGreen))),
                    ],
                  ),
                ),

                if (report.teacherRemarks.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.04),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(Icons.school, size: 16, color: AppTheme.sgpcGold),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Principal / Teacher Remark: ${report.teacherRemarks}',
                            style: const TextStyle(fontSize: 12, fontStyle: FontStyle.italic, color: Colors.white70),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],

                const SizedBox(height: 16),

                // Download Button
                ElevatedButton.icon(
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('Report Card for ${report.examName} downloaded as PDF.'),
                        backgroundColor: AppTheme.accentGreen,
                      ),
                    );
                  },
                  icon: const Icon(Icons.download, size: 18),
                  label: Text(loc['download_report_card']),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.sgpcGold,
                    foregroundColor: Colors.black,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
