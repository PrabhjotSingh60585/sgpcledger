import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../core/app_constants.dart';

/// Response wrapper for API calls
class ApiResponse<T> {
  final bool success;
  final T? data;
  final String? error;
  final bool isOfflineData;

  const ApiResponse({
    required this.success,
    this.data,
    this.error,
    this.isOfflineData = false,
  });

  factory ApiResponse.ok(T data, {bool isOffline = false}) => ApiResponse(
    success: true,
    data: data,
    isOfflineData: isOffline,
  );

  factory ApiResponse.err(String error) => ApiResponse(
    success: false,
    error: error,
  );
}

/// Service handling HTTP calls and offline caching with the SGPC Ledger Backend
class ApiService {
  String _baseUrl = AppConstants.defaultBaseUrl;

  ApiService() {
    _loadConfiguredUrl();
  }

  String get baseUrl => _baseUrl;

  void setBaseUrl(String url) async {
    _baseUrl = url.replaceAll(RegExp(r'/+$'), '');
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('sgpc_custom_base_url', _baseUrl);
  }

  Future<void> _loadConfiguredUrl() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString('sgpc_custom_base_url');
    if (saved != null && saved.isNotEmpty) {
      _baseUrl = saved;
    }
  }

  /// Calls the SGPC student access backend endpoint: POST /api/auth/student-access
  Future<ApiResponse<Map<String, dynamic>>> postStudentAccess(
    Map<String, dynamic> body, {
    String? token,
  }) async {
    final url = Uri.parse('$_baseUrl/api/auth/student-access');
    try {
      final headers = {
        'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

      final response = await http
          .post(url, headers: headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 12));

      final json = jsonDecode(response.body);

      if (response.statusCode >= 200 && response.statusCode < 300) {
        if (json is Map<String, dynamic>) {
          return ApiResponse.ok(json);
        }
        return ApiResponse.ok({'result': json});
      } else {
        final err = json is Map && json['error'] != null
            ? json['error'].toString()
            : 'Server error: ${response.statusCode}';
        return ApiResponse.err(err);
      }
    } on SocketException {
      return ApiResponse.err(
        'Unable to connect to SGPC Ledger server. Please check your internet connection.',
      );
    } on http.ClientException {
      return ApiResponse.err('Network communication error. Please try again.');
    } catch (e) {
      return ApiResponse.err('Connection failed: ${e.toString()}');
    }
  }

  /// Cache offline data safely
  Future<void> cacheData(String key, dynamic data) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cache_$key', jsonEncode(data));
      await prefs.setString('cache_time_$key', DateTime.now().toIso8601String());
    } catch (_) {}
  }

  /// Retrieve cached offline data
  Future<Map<String, dynamic>?> getCachedData(String key) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final str = prefs.getString('cache_$key');
      if (str != null) {
        return jsonDecode(str) as Map<String, dynamic>;
      }
    } catch (_) {}
    return null;
  }
}
