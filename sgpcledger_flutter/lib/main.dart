import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import 'core/app_constants.dart';
import 'core/app_localization.dart';
import 'core/app_theme.dart';
import 'services/api_service.dart';
import 'services/auth_service.dart';
import 'services/student_data_service.dart';
import 'screens/auth/login_screen.dart';
import 'screens/navigation/main_nav_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Set system UI overlay style
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: AppTheme.sgpcNavyDark,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );

  runApp(const SGPCStudentApp());
}

class SGPCStudentApp extends StatelessWidget {
  const SGPCStudentApp({super.key});

  @override
  Widget build(BuildContext context) {
    final apiService = ApiService();

    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => AppLocalization()),
        Provider.value(value: apiService),
        ChangeNotifierProvider(create: (_) => AuthService(apiService)),
        ChangeNotifierProvider(create: (_) => StudentDataService(apiService)),
      ],
      child: Consumer<AuthService>(
        builder: (context, auth, _) {
          return MaterialApp(
            title: AppConstants.appName,
            debugShowCheckedModeBanner: false,
            theme: AppTheme.lightTheme,
            darkTheme: AppTheme.darkTheme,
            themeMode: ThemeMode.dark, // Default to SGPC Royal Dark Mode
            home: auth.isAuthenticated ? const MainNavScreen() : const LoginScreen(),
          );
        },
      ),
    );
  }
}
