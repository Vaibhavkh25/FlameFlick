import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/models.dart';

/// HTTP client for the FlameFlick API (platform/backend).
///
/// Set the base URL at build time, e.g.
///   flutter run --dart-define=FLAMEFLICK_API_URL=http://192.168.1.20:3001/api
/// The default targets the API on the host machine from an Android emulator.
class ApiService {
  static const String baseUrl = String.fromEnvironment('FLAMEFLICK_API_URL', defaultValue: 'http://10.0.2.2:3001/api');

  /// JWT from [login]; sent as a Bearer token on authenticated calls.
  static String? token;

  static Map<String, String> _headers({bool jsonBody = false}) => {
        'Accept': 'application/json',
        if (jsonBody) 'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      };

  static dynamic _decode(http.Response res, String what) {
    if (res.statusCode >= 200 && res.statusCode < 300) return json.decode(res.body);
    String message = 'Failed to $what (${res.statusCode})';
    try {
      final body = json.decode(res.body);
      if (body is Map && body['message'] != null) message = body['message'].toString();
    } catch (_) {}
    throw Exception(message);
  }

  /// POST /auth/login — stores the token for later calls and returns the user.
  static Future<Map<String, dynamic>> login(String email, String password) async {
    final res = await http.post(Uri.parse('$baseUrl/auth/login'), headers: _headers(jsonBody: true), body: json.encode({'email': email, 'password': password}));
    final data = _decode(res, 'sign in') as Map<String, dynamic>;
    token = data['access_token'] as String?;
    return data['user'] as Map<String, dynamic>;
  }

  static Future<List<Vendor>> getVendors() async {
    final data = _decode(await http.get(Uri.parse('$baseUrl/vendors'), headers: _headers()), 'load vendors') as List<dynamic>;
    return data.map((v) => Vendor.fromJson(v as Map<String, dynamic>)).toList();
  }

  static Future<List<MenuItem>> getVendorMenu(String vendorId) async {
    final data = _decode(await http.get(Uri.parse('$baseUrl/vendors/$vendorId/menu'), headers: _headers()), 'load menu') as List<dynamic>;
    return data.map((m) => MenuItem.fromJson(m as Map<String, dynamic>)).toList();
  }

  /// POST /orders — the server prices the cart; the user comes from the token.
  /// [items] is a list of {menuItemId, quantity}.
  static Future<Map<String, dynamic>> createOrder({required List<Map<String, dynamic>> items, String? promoCode}) async {
    final res = await http.post(
      Uri.parse('$baseUrl/orders'),
      headers: _headers(jsonBody: true),
      body: json.encode({'items': items, if (promoCode != null && promoCode.isNotEmpty) 'promoCode': promoCode}),
    );
    return _decode(res, 'create order') as Map<String, dynamic>;
  }

  /// POST /payments/demo-wallet — pays with SIMULATED demo credits (no real money).
  static Future<Map<String, dynamic>> payWithDemoWallet(String orderId) async {
    final res = await http.post(Uri.parse('$baseUrl/payments/demo-wallet'), headers: _headers(jsonBody: true), body: json.encode({'orderId': orderId}));
    return _decode(res, 'pay') as Map<String, dynamic>;
  }

  /// GET /nutrition/me?date=YYYY-MM-DD for the signed-in user.
  static Future<Map<String, dynamic>> getNutrition(String date) async {
    return _decode(await http.get(Uri.parse('$baseUrl/nutrition/me?date=$date'), headers: _headers()), 'load nutrition') as Map<String, dynamic>;
  }
}
