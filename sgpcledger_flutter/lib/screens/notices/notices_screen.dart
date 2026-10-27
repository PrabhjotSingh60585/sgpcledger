import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../services/student_data_service.dart';

class NoticesScreen extends StatefulWidget {
  const NoticesScreen({super.key});

  @override
  State<NoticesScreen> createState() => _NoticesScreenState();
}

class _NoticesScreenState extends State<NoticesScreen> {
  String _selectedCategory = 'All';

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final data = Provider.of<StudentDataService>(context);

    final categories = ['All', 'General', 'Examination', 'Holiday', 'Urgent'];
    final filtered = _selectedCategory == 'All'
        ? data.notices
        : _selectedCategory == 'Urgent'
            ? data.notices.where((n) => n.isImportant).toList()
            : data.notices.where((n) => n.category.toLowerCase() == _selectedCategory.toLowerCase()).toList();

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      appBar: AppBar(
        backgroundColor: AppTheme.sgpcNavyDark,
        title: Text(loc['notices_title'], style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
        elevation: 0,
      ),
      body: Column(
        children: [
          // Category selector pills
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            child: Row(
              children: categories.map((cat) {
                final isSel = _selectedCategory == cat;
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(cat),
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
                        _selectedCategory = cat;
                      });
                    },
                  ),
                );
              }).toList(),
            ),
          ),

          // Notices List
          Expanded(
            child: filtered.isEmpty
                ? const Center(child: Text('No announcements found', style: TextStyle(color: Colors.white54)))
                : ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: filtered.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 12),
                    itemBuilder: (ctx, idx) {
                      final notice = filtered[idx];
                      return InkWell(
                        onTap: () => data.markNoticeAsRead(notice.id),
                        borderRadius: BorderRadius.circular(20),
                        child: Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: AppTheme.sgpcNavyCard,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(
                              color: notice.isImportant
                                  ? AppTheme.sgpcGold.withValues(alpha: 0.4)
                                  : Colors.white.withValues(alpha: 0.08),
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  if (!notice.isRead)
                                    Container(
                                      width: 8,
                                      height: 8,
                                      margin: const EdgeInsets.only(right: 8),
                                      decoration: const BoxDecoration(
                                        color: AppTheme.sgpcGold,
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                  if (notice.isImportant)
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                      margin: const EdgeInsets.only(right: 8),
                                      decoration: BoxDecoration(
                                        color: AppTheme.sgpcGoldContainer,
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: const Text(
                                        'URGENT',
                                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold),
                                      ),
                                    ),
                                  Expanded(
                                    child: Text(
                                      notice.title,
                                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold, color: Colors.white),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Text(
                                notice.content,
                                style: TextStyle(fontSize: 13, color: Colors.white.withValues(alpha: 0.8), height: 1.4),
                              ),
                              const SizedBox(height: 12),
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    'Issued by: ${notice.author}',
                                    style: TextStyle(fontSize: 11, fontStyle: FontStyle.italic, color: Colors.white.withValues(alpha: 0.5)),
                                  ),
                                  Text(
                                    notice.date,
                                    style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.6)),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
