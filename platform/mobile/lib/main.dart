import 'package:flutter/material.dart';
import 'screens/home_screen.dart';
import 'screens/auth_screen.dart';
import 'screens/vendor_menu_screen.dart';
import 'screens/item_detail_screen.dart';
import 'screens/cart_screen.dart';
import 'screens/checkout_screen.dart';
import 'screens/order_confirmation_screen.dart';
import 'screens/nutrition_screen.dart';

/// FlameFlick companion app (prototype UI; see README.md for its status)
void main() {
  runApp(const FlameFlickApp());
}

class FlameFlickApp extends StatelessWidget {
  const FlameFlickApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FlameFlick',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFFF4A1C),
          brightness: Brightness.dark,
          surface: const Color(0xFF2B201B),
        ),
        useMaterial3: true,
        elevatedButtonTheme: ElevatedButtonThemeData(
          style: ElevatedButton.styleFrom(
            backgroundColor: const Color(0xFFFF4A1C),
            foregroundColor: const Color(0xFF210F06),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          ),
        ),
      ),
      initialRoute: '/auth',
      routes: {
        '/auth': (context) => const AuthScreen(),
        '/home': (context) => const HomeScreen(),
        '/vendor-menu': (context) => const VendorMenuScreen(),
        '/item-detail': (context) => const ItemDetailScreen(),
        '/cart': (context) => const CartScreen(),
        '/checkout': (context) => const CheckoutScreen(),
        '/order-confirmation': (context) => const OrderConfirmationScreen(),
        '/nutrition': (context) => const NutritionScreen(),
      },
    );
  }
}
