import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';

class GrievanceScreen extends StatefulWidget {
  const GrievanceScreen({super.key});

  @override
  State<GrievanceScreen> createState() => _GrievanceScreenState();
}

class _GrievanceScreenState extends State<GrievanceScreen> {
  final _subjectController = TextEditingController();
  final _descController = TextEditingController();
  String _selectedCategory = 'Academic';

  final List<Map<String, dynamic>> _tickets = [
    {
      'id': 'GRV-2026-081',
      'category': 'Transport',
      'subject': 'Morning bus delay on GT Road route',
      'status': 'Resolved',
      'date': '2026-10-15',
      'resolution': 'Route was adjusted due to highway flyover repair. Driver has been instructed.',
    },
    {
      'id': 'GRV-2026-094',
      'category': 'Academic',
      'subject': 'Request for Science Lab practical make-up session',
      'status': 'In Progress',
      'date': '2026-10-22',
      'resolution': 'Forwarded to Physics Department Head. Session scheduled for Friday.',
    },
  ];

  @override
  void dispose() {
    _subjectController.dispose();
    _descController.dispose();
    super.dispose();
  }

  void _showNewTicketModal(AppLocalization loc) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.sgpcNavyCard,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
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
              const Row(
                children: [
                  Icon(Icons.support_agent, color: AppTheme.sgpcGold),
                  SizedBox(width: 12),
                  Text('Submit Helpdesk Ticket', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: Colors.white)),
                ],
              ),
              const SizedBox(height: 16),
              const Text('Issue Category', style: TextStyle(fontSize: 12, color: Colors.white70)),
              const SizedBox(height: 6),
              DropdownButtonFormField<String>(
                initialValue: _selectedCategory,
                dropdownColor: AppTheme.sgpcNavyMedium,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 10)),
                items: ['Academic', 'Fee & Billing', 'Transport', 'Infrastructure', 'General']
                    .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                    .toList(),
                onChanged: (val) {
                  if (val != null) setModalState(() => _selectedCategory = val);
                },
              ),
              const SizedBox(height: 14),
              const Text('Subject', style: TextStyle(fontSize: 12, color: Colors.white70)),
              const SizedBox(height: 6),
              TextField(
                controller: _subjectController,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(hintText: 'Brief summary of issue...'),
              ),
              const SizedBox(height: 14),
              const Text('Detailed Description', style: TextStyle(fontSize: 12, color: Colors.white70)),
              const SizedBox(height: 6),
              TextField(
                controller: _descController,
                maxLines: 4,
                style: const TextStyle(color: Colors.white),
                decoration: const InputDecoration(hintText: 'Provide full details so school administration can assist...'),
              ),
              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: () {
                  final subj = _subjectController.text.trim();
                  final desc = _descController.text.trim();
                  if (subj.isEmpty || desc.isEmpty) return;

                  setState(() {
                    _tickets.insert(0, {
                      'id': 'GRV-2026-${DateTime.now().millisecondsSinceEpoch.toString().substring(8)}',
                      'category': _selectedCategory,
                      'subject': subj,
                      'status': 'Submitted',
                      'date': DateTime.now().toIso8601String().substring(0, 10),
                      'resolution': 'Assigned to School Support Desk.',
                    });
                  });

                  _subjectController.clear();
                  _descController.clear();
                  Navigator.of(ctx).pop();

                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('Grievance ticket registered! Tracking ID generated.'),
                      backgroundColor: AppTheme.accentGreen,
                    ),
                  );
                },
                child: const Text('Register Helpdesk Ticket'),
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

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      appBar: AppBar(
        backgroundColor: AppTheme.sgpcNavyDark,
        title: Text(loc['helpdesk_title'], style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
        elevation: 0,
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppTheme.sgpcGold,
        foregroundColor: Colors.black,
        onPressed: () => _showNewTicketModal(loc),
        icon: const Icon(Icons.add),
        label: const Text('New Ticket', style: TextStyle(fontWeight: FontWeight.bold)),
      ),
      body: _tickets.isEmpty
          ? const Center(child: Text('No helpdesk tickets on file', style: TextStyle(color: Colors.white54)))
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: _tickets.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (ctx, idx) {
                final t = _tickets[idx];
                final isResolved = t['status'] == 'Resolved';

                return Container(
                  padding: const EdgeInsets.all(16),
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
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              t['category'].toString(),
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                            ),
                          ),
                          const Spacer(),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: isResolved
                                  ? AppTheme.accentGreen.withValues(alpha: 0.15)
                                  : AppTheme.sgpcGold.withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              t['status'].toString(),
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: isResolved ? AppTheme.accentGreen : AppTheme.sgpcGold,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        t['subject'].toString(),
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Ticket: ${t['id']} • Date: ${t['date']}',
                        style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.5)),
                      ),
                      if (t['resolution'] != null) ...[
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.04),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Row(
                            children: [
                              const Icon(Icons.check_circle_outline, size: 14, color: AppTheme.accentGreen),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  t['resolution'].toString(),
                                  style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.8)),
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
    );
  }
}
