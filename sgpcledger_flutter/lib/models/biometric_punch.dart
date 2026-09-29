class BiometricPunch {
  final String id;
  final String biometricId;
  final String? direction;
  final String logDate;
  final String logTime;
  final String? deviceNo;
  final String? deviceName;
  final String receivedAt;
  final String source;

  BiometricPunch({
    required this.id,
    required this.biometricId,
    this.direction,
    required this.logDate,
    required this.logTime,
    this.deviceNo,
    this.deviceName,
    required this.receivedAt,
    required this.source,
  });

  factory BiometricPunch.fromJson(Map<String, dynamic> json) {
    return BiometricPunch(
      id: json['id'] ?? '',
      biometricId: json['biometricId'] ?? '',
      direction: json['direction'],
      logDate: json['logDate'] ?? '',
      logTime: json['logTime'] ?? '',
      deviceNo: json['deviceNo'],
      deviceName: json['deviceName'],
      receivedAt: json['receivedAt'] ?? '',
      source: json['source'] ?? 'LOCAL_JSON',
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'biometricId': biometricId,
      'direction': direction,
      'logDate': logDate,
      'logTime': logTime,
      'deviceNo': deviceNo,
      'deviceName': deviceName,
      'receivedAt': receivedAt,
      'source': source,
    };
  }
}
