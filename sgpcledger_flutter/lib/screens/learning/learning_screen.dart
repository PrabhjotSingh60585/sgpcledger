import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';

class LearningScreen extends StatefulWidget {
  const LearningScreen({super.key});

  @override
  State<LearningScreen> createState() => _LearningScreenState();
}

class _LearningScreenState extends State<LearningScreen> {
  final _doubtController = TextEditingController();
  String _selectedSubject = 'Mathematics';

  final List<Map<String, dynamic>> _lessons = [
    {
      'subject': 'Mathematics',
      'title': 'Chapter 4: Quadratic Equations Comprehensive Notes',
      'type': 'PDF Notes',
      'size': '2.4 MB',
      'icon': Icons.picture_as_pdf,
    },
    {
      'subject': 'Physics',
      'title': 'Optics Ray Diagrams & Formulas Revision Guide',
      'type': 'Study Material',
      'size': '3.1 MB',
      'icon': Icons.picture_as_pdf,
    },
    {
      'subject': 'Punjabi',
      'title': 'ਵਾਰ ਸ਼ਾਹ ਮੁਹੰਮਦ: ਵਿਆਖਿਆ ਅਤੇ ਸਵਾਲ-ਜਵਾਬ',
      'type': 'Gurmukhi Notes',
      'size': '1.8 MB',
      'icon': Icons.menu_book,
    },
    {
      'subject': 'Divinity & History',
      'title': 'ਸਿੱਖ ਇਤਿਹਾਸ: ਚਾਰ ਸਾਹਿਬਜ਼ਾਦਿਆਂ ਦੀ ਸ਼ਹਾਦਤ',
      'type': 'Historical Document',
      'size': '4.2 MB',
      'icon': Icons.auto_stories,
    },
  ];

  @override
  void dispose() {
    _doubtController.dispose();
    super.dispose();
  }

  void _showAskDoubtDialog(AppLocalization loc) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.sgpcNavyCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Row(
          children: [
            const Icon(Icons.help_outline, color: AppTheme.sgpcGold),
            const SizedBox(width: 10),
            Text(loc['ask_doubt'], style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white)),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Select Subject:', style: TextStyle(fontSize: 12, color: Colors.white70)),
            const SizedBox(height: 6),
            DropdownButtonFormField<String>(
              initialValue: _selectedSubject,
              dropdownColor: AppTheme.sgpcNavyMedium,
              style: const TextStyle(color: Colors.white),
              decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 10)),
              items: ['Mathematics', 'Physics', 'Chemistry', 'Punjabi', 'English', 'Divinity']
                  .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                  .toList(),
              onChanged: (val) {
                if (val != null) setState(() => _selectedSubject = val);
              },
            ),
            const SizedBox(height: 12),
            const Text('Type your academic query:', style: TextStyle(fontSize: 12, color: Colors.white70)),
            const SizedBox(height: 6),
            TextField(
              controller: _doubtController,
              maxLines: 4,
              style: const TextStyle(color: Colors.white, fontSize: 13),
              decoration: const InputDecoration(hintText: 'Explain the question or step where you need clarification...'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel', style: TextStyle(color: Colors.white60)),
          ),
          ElevatedButton(
            onPressed: () {
              final txt = _doubtController.text.trim();
              if (txt.isEmpty) return;
              Navigator.of(ctx).pop();
              _doubtController.clear();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Academic doubt forwarded to your Subject Teacher! Response will arrive in Digital Diary.'),
                  backgroundColor: AppTheme.accentGreen,
                ),
              );
            },
            child: const Text('Send Question'),
          ),
        ],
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
        title: Text(loc['learning_title'], style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
        elevation: 0,
        actions: [
          IconButton(
            onPressed: () => _showAskDoubtDialog(loc),
            icon: const Icon(Icons.chat_bubble_outline, color: AppTheme.sgpcGold),
            tooltip: loc['ask_doubt'],
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Hero Ask Doubt Banner
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF1E3A5F), Color(0xFF0C2340)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppTheme.sgpcGold.withValues(alpha: 0.3)),
              ),
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppTheme.sgpcGold.withValues(alpha: 0.2),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(Icons.psychology, color: AppTheme.sgpcGold, size: 28),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Have a question on lessons?',
                          style: TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Submit doubts directly to school teachers.',
                          style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.7)),
                        ),
                      ],
                    ),
                  ),
                  ElevatedButton(
                    onPressed: () => _showAskDoubtDialog(loc),
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    child: const Text('Ask', style: TextStyle(fontSize: 12)),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 24),

            // Study Materials
            Text(
              loc['study_material'],
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
            ),
            const SizedBox(height: 12),

            ListView.separated(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              itemCount: _lessons.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (ctx, idx) {
                final item = _lessons[idx];
                return Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppTheme.sgpcNavyCard,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
                  ),
                  child: Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppTheme.sgpcGold.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Icon(item['icon'] as IconData, color: AppTheme.sgpcGold, size: 24),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              item['subject'].toString(),
                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              item['title'].toString(),
                              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.white),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${item['type']} • ${item['size']}',
                              style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.5)),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.download_rounded, color: AppTheme.sgpcGold),
                        tooltip: 'Download Notes',
                        onPressed: () {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text('Downloading ${item['title']}...'),
                              backgroundColor: AppTheme.accentGreen,
                            ),
                          );
                        },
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
}
