import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;
import '../models/biometric_punch.dart';

class LocalDatabaseService {
  static Future<List<BiometricPunch>> loadBiometricPunches() async {
    try {
      final jsonString = await rootBundle.loadString('assets/local_biometric_db.json');
      final Map<String, dynamic> data = json.decode(jsonString);
      final List<dynamic> punchesJson = data['punches'] ?? [];
      return punchesJson.map((j) => BiometricPunch.fromJson(j)).toList();
    } catch (e) {
      debugPrint('Error loading biometric database: $e');
      return [];
    }
  }

  static Future<Map<String, dynamic>> loadBiometricConfig() async {
    try {
      final jsonString = await rootBundle.loadString('assets/biometric.config.json');
      return json.decode(jsonString);
    } catch (e) {
      debugPrint('Error loading biometric config: $e');
      return {};
    }
  }
}
