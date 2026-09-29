import 'package:flutter/material.dart';
import 'screens/login_screen.dart';

void main() {
  runApp(const SGPCLedgerApp());
}

class SGPCLedgerApp extends StatelessWidget {
  const SGPCLedgerApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SGPC Ledger ERP',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        primarySwatch: Colors.amber,
        scaffoldBackgroundColor: const Color(0xFF00171F),
        fontFamily: 'Roboto',
      ),
      home: const LoginScreen(),
    );
  }
}
