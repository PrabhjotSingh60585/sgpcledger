import 'package:flutter/material.dart';
import '../services/local_database_service.dart';
import '../models/biometric_punch.dart';

class DashboardScreen extends StatefulWidget {
  final String role;
  final String email;

  const DashboardScreen({Key? key, required this.role, required this.email}) : super(key: key);

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  List<BiometricPunch> _punches = [];
  bool _isLoadingPunches = true;

  @override
  void initState() {
    super.overrideInState();
    _loadData();
  }

  void _loadData() async {
    final list = await LocalDatabaseService.loadBiometricPunches();
    setState(() {
      _punches = list;
      _isLoadingPunches = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF00171F),
      appBar: AppBar(
        backgroundColor: const Color(0xFF00222E),
        title: Text('SGPC LEDGER (${widget.role.toUpperCase()})'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: Colors.amber.withOpacity(0.15),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.amber.withOpacity(0.4)),
              ),
              child: Column(
                crossAxisAlignment: CrossAlignment.start,
                children: [
                  Text('ACTIVE SESSION: ${widget.email.isEmpty ? "Authorized Officer" : widget.email}',
                      style: const TextStyle(color: Colors.amber, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 6),
                  const Text('46 Standard SGPC Budget Heads Synced • Offline Local DB Active',
                      style: TextStyle(color: Colors.white70, fontSize: 12)),
                ],
              ),
            ),
            const SizedBox(height: 20),
            const Text('ERP Core Suite', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            GridView.count(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              crossAxisCount: 2,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
              childAspectRatio: 1.3,
              children: [
                _buildCard('Salary & Payroll Desk', Icons.fingerprint, Colors.emerald, 'Biometric Sync & Audit'),
                _buildCard('SGPC Budget Directory', Icons.pie_chart, Colors.amber, '46 Statutory Heads'),
                _buildCard('DAK Communication Hub', Icons.send, Colors.orange, 'Dispatch & Inward Diary'),
                _buildCard('Advances & Loans', Icons.account_balance_wallet, Colors.lightBlue, 'Outstanding Tracking'),
                _buildCard('Student Fee Terminal', Icons.receipt_long, Colors.purple, 'UPI QR & Collections'),
                _buildCard('Daybook & Ledgers', Icons.scale, Colors.teal, 'Double-Entry Ledger'),
              ],
            ),
            const SizedBox(height: 24),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text('Local Biometric Attendance Database', style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold)),
                Text('${_punches.length} Punches Loaded', style: const TextStyle(color: Colors.amber, fontSize: 12)),
              ],
            ),
            const SizedBox(height: 12),
            _isLoadingPunches
                ? const Center(child: CircularProgressIndicator(color: Colors.amber))
                : ListView.builder(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    itemCount: _punches.length > 5 ? 5 : _punches.length,
                    itemBuilder: (context, index) {
                      final p = _punches[index];
                      return Card(
                        color: Colors.white.withOpacity(0.05),
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          leading: const Icon(Icons.check_circle, color: Colors.emerald),
                          title: Text('Biometric ID: ${p.biometricId}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                          subtitle: Text('Date: ${p.logDate} ${p.logTime} • Source: ${p.source}', style: const TextStyle(color: Colors.white60, fontSize: 11)),
                          trailing: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            decoration: BoxDecoration(color: Colors.amber.withOpacity(0.2), borderRadius: BorderRadius.circular(8)),
                            child: Text(p.direction ?? 'In', style: const TextStyle(color: Colors.amber, fontSize: 10, fontWeight: FontWeight.bold)),
                          ),
                        ),
                      );
                    },
                  ),
          ],
        ),
      ),
    );
  }

  Widget _buildCard(String title, IconData icon, Color color, String subtitle) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white.withOpacity(0.05),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withOpacity(0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, color: color, size: 28),
          const SizedBox(height: 8),
          Text(title, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12)),
          const SizedBox(height: 2),
          Text(subtitle, style: const TextStyle(color: Colors.white54, fontSize: 10)),
        ],
      ),
    );
  }
}
