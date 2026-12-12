import 'package:flutter/material.dart';
import 'core/api_client.dart';
import 'core/api_config.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'core/session_store.dart';
import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'screens/register_screen.dart';
import 'services/auth_service.dart';
import 'services/notification_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await NotificationService().initialize();
  runApp(const PetHealthApp());
}

class PetHealthApp extends StatefulWidget {
  const PetHealthApp({super.key});

  @override
  State<PetHealthApp> createState() => _PetHealthAppState();
}

class _PetHealthAppState extends State<PetHealthApp> {
  late final SessionStore _sessionStore;
  late final ApiClient _api;
  late final AuthService _auth;
  bool _checkingSession = true;
  bool _authenticated = false;
  bool _showRegister = false;

  @override
  void initState() {
    super.initState();
    _sessionStore = SessionStore();
    _api = ApiClient(
      baseUrl: ApiConfig.baseUrl,
      onExpired: _expire,
      sessionStore: _sessionStore,
    );
    _auth = AuthService(_api, _sessionStore);
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    var valid = false;
    try {
      valid = await _sessionStore.restore();
      if (!valid) await _sessionStore.clear();
    } catch (_) {
      valid = false;
    }
    if (!valid) await NotificationService().cancel();
    if (!mounted) return;
    setState(() {
      _authenticated = valid;
      _checkingSession = false;
    });
  }

  void _authenticatedNow() {
    setState(() {
      _authenticated = true;
      _showRegister = false;
    });
  }

  final _navigator = GlobalKey<NavigatorState>();
  Future<void> _expire() async {
    try {
      await _sessionStore.clear();
    } finally {
      await _signedOut();
    }
  }

  Future<void> _logout() async {
    try {
      await _auth.logout();
    } finally {
      await _signedOut();
    }
  }

  Future<void> _signedOut() async {
    _navigator.currentState?.popUntil((route) => route.isFirst);
    await NotificationService().cancel();
    if (!mounted) return;
    setState(() => _authenticated = false);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: _navigator,
      locale: const Locale('pt', 'BR'),
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      supportedLocales: const [Locale('pt', 'BR')],
      debugShowCheckedModeBanner: false,
      title: 'Pet Health Record',
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFF2D6A4F),
        inputDecorationTheme:
            const InputDecorationTheme(border: OutlineInputBorder()),
        cardTheme: const CardThemeData(margin: EdgeInsets.zero),
      ),
      home: _checkingSession
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : _authenticated
              ? HomeScreen(api: _api, onLogout: _logout)
              : _showRegister
                  ? RegisterScreen(
                      authService: _auth,
                      onAuthenticated: _authenticatedNow,
                      onBack: () => setState(() => _showRegister = false),
                    )
                  : LoginScreen(
                      authService: _auth,
                      onAuthenticated: _authenticatedNow,
                      onRegister: () => setState(() => _showRegister = true),
                    ),
    );
  }
}
