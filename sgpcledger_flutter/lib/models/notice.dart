/// School announcements and circulars targeted to students and parents
class Notice {
  final String id;
  final String title;
  final String content;
  final String date;
  final String category; // 'General', 'Examination', 'Holiday', 'Fee', 'Urgent'
  final String author;
  final bool isImportant;
  final bool isRead;
  final String? attachmentUrl;

  const Notice({
    required this.id,
    required this.title,
    required this.content,
    required this.date,
    this.category = 'General',
    this.author = 'Principal Office',
    this.isImportant = false,
    this.isRead = false,
    this.attachmentUrl,
  });

  Notice copyWith({bool? isRead}) {
    return Notice(
      id: id,
      title: title,
      content: content,
      date: date,
      category: category,
      author: author,
      isImportant: isImportant,
      isRead: isRead ?? this.isRead,
      attachmentUrl: attachmentUrl,
    );
  }

  factory Notice.fromJson(Map<String, dynamic> json, {String? id}) {
    return Notice(
      id: id ?? json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? 'Notice',
      content: json['content']?.toString() ?? json['description']?.toString() ?? '',
      date: json['date']?.toString() ?? (json['createdAt'] != null ? json['createdAt'].toString().substring(0, 10) : ''),
      category: json['category']?.toString() ?? 'General',
      author: json['author']?.toString() ?? json['postedBy']?.toString() ?? 'School Office',
      isImportant: json['isImportant'] == true || json['priority'] == 'urgent',
      isRead: json['isRead'] == true,
      attachmentUrl: json['attachmentUrl']?.toString(),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'content': content,
    'date': date,
    'category': category,
    'author': author,
    'isImportant': isImportant,
    'isRead': isRead,
    'attachmentUrl': attachmentUrl,
  };
}
