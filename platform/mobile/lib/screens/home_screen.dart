import 'package:flutter/material.dart';

/// Home Screen — Vendor list
class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  // Sample vendors for the prototype UI (the API serves the real list via ApiService.getVendors)
  static final vendors = [
    {'id': 'campus-cafe', 'name': 'Campus Café', 'location': 'Main Lobby', 'items': 5},
    {'id': 'food-corner', 'name': 'Food Corner', 'location': 'Food Court', 'items': 5},
    {'id': 'quick-bites', 'name': 'Quick Bites', 'location': 'Library Wing', 'items': 5},
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Row(children: [Text('🔥 '), Text('FlameFlick', style: TextStyle(fontWeight: FontWeight.bold))]),
        actions: [
          IconButton(icon: const Icon(Icons.restaurant_menu), onPressed: () => Navigator.pushNamed(context, '/nutrition')),
          IconButton(icon: const Icon(Icons.shopping_cart), onPressed: () => Navigator.pushNamed(context, '/cart')),
        ],
      ),
      body: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: vendors.length,
        itemBuilder: (context, index) {
          final v = vendors[index];
          return Card(
            margin: const EdgeInsets.only(bottom: 12),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            child: InkWell(
              onTap: () => Navigator.pushNamed(context, '/vendor-menu', arguments: v),
              borderRadius: BorderRadius.circular(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    height: 100,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(colors: [Colors.orange.shade100, Colors.orange.shade200]),
                      borderRadius: const BorderRadius.vertical(top: Radius.circular(16)),
                    ),
                    child: const Center(child: Text('🏪', style: TextStyle(fontSize: 40))),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(v['name'] as String, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                        const SizedBox(height: 4),
                        Text('📍 ${v['location']}', style: TextStyle(color: Colors.grey[600], fontSize: 13)),
                        const SizedBox(height: 8),
                        Text('${v['items']} items available', style: TextStyle(color: Colors.grey[400], fontSize: 12)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
