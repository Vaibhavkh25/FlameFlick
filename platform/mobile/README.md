# FlameFlick companion app (Flutter prototype)

A Flutter app for ordering from a phone instead of the kiosk.

**Status: prototype.** The screens (sign-in, vendor list, menu, item detail, cart, checkout, pickup confirmation, nutrition) exist with sample data. `lib/services/api_service.dart` matches the real FlameFlick API (login with JWT, vendors, menu, create order, demo-wallet payment, nutrition), but the screens are not wired to it yet. The app has not been built or tested as part of this repository's checks.

## Run

```bash
flutter pub get
flutter run --dart-define=FLAMEFLICK_API_URL=http://10.0.2.2:3001/api   # Android emulator → API on your computer
flutter test
```

On a physical device use your computer's LAN address, for example `http://192.168.1.20:3001/api`. Native apps are not subject to CORS.

## Structure

```
lib/
  main.dart                 app entry, theme and routes
  models/models.dart        MenuItem, Vendor, CartItem
  services/api_service.dart HTTP client for the FlameFlick API
  screens/                  one file per screen
  widgets/item_card.dart    reusable menu item card
test/item_card_test.dart    widget test
```

## Next steps

1. Call `ApiService.login` from the sign-in screen and keep the user in a `provider` model.
2. Load vendors and menus with `getVendors` / `getVendorMenu` instead of the sample lists.
3. Keep the cart in a `ChangeNotifier`, then call `createOrder` and `payWithDemoWallet` at checkout and show the returned pickup code as a QR (`qr_flutter`).
