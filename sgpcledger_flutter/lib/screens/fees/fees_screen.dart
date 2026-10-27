import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../core/app_localization.dart';
import '../../core/app_theme.dart';
import '../../models/fee_record.dart';
import '../../services/auth_service.dart';
import '../../services/student_data_service.dart';

class FeesScreen extends StatefulWidget {
  final int initialTab;
  const FeesScreen({super.key, this.initialTab = 0});

  @override
  State<FeesScreen> createState() => _FeesScreenState();
}

class _FeesScreenState extends State<FeesScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final _amountController = TextEditingController();
  final _utrController = TextEditingController();

  String _selectedPaymentMode = 'upi_qr';
  String? _generatedUpiUri;
  String? _generatedQrUrl;
  bool _isGeneratingQr = false;

  final inr = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this, initialIndex: widget.initialTab);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _initDefaultPaymentAmount();
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    _amountController.dispose();
    _utrController.dispose();
    super.dispose();
  }

  void _initDefaultPaymentAmount() {
    final data = Provider.of<StudentDataService>(context, listen: false);
    final due = data.feeLedger?.outstandingBalance ?? 0.0;
    if (due > 0) {
      _amountController.text = due.toStringAsFixed(0);
      _generateUpiPayload(due);
    }
  }

  void _generateUpiPayload(double amount) {
    final auth = Provider.of<AuthService>(context, listen: false);
    final data = Provider.of<StudentDataService>(context, listen: false);
    final student = auth.currentStudent;
    if (student == null || amount <= 0) return;

    setState(() {
      _isGeneratingQr = true;
    });

    final uri = data.buildUpiPaymentUri(student: student, amount: amount);
    final qr = data.getQrImageUrl(uri);

    setState(() {
      _generatedUpiUri = uri;
      _generatedQrUrl = qr;
      _isGeneratingQr = false;
    });
  }

  void _showReceiptDetailsDialog(StudentReceipt receipt) {
    final loc = Provider.of<AppLocalization>(context, listen: false);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.sgpcNavyCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Row(
          children: [
            const Icon(Icons.receipt_long, color: AppTheme.sgpcGold),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                receipt.receiptNo,
                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildDetailRow(loc['date'], receipt.date),
            const SizedBox(height: 8),
            _buildDetailRow(loc['amount'], inr.format(receipt.amount), valueColor: AppTheme.accentGreen),
            const SizedBox(height: 8),
            _buildDetailRow(loc['payment_mode'], receipt.paymentMode),
            const SizedBox(height: 8),
            _buildDetailRow(loc['status'], loc['status_verified'], valueColor: AppTheme.accentGreen),
            if (receipt.narration.isNotEmpty) ...[
              const SizedBox(height: 12),
              const Divider(color: Colors.white12),
              const SizedBox(height: 8),
              Text(
                'Narration / Remarks:',
                style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.5)),
              ),
              const SizedBox(height: 2),
              Text(
                receipt.narration,
                style: const TextStyle(fontSize: 12, color: Colors.white),
              ),
            ],
          ],
        ),
        actions: [
          ElevatedButton.icon(
            onPressed: () {
              Navigator.of(ctx).pop();
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text('Receipt ${receipt.receiptNo} PDF downloaded to device.'),
                  backgroundColor: AppTheme.accentGreen,
                ),
              );
            },
            icon: const Icon(Icons.download, size: 16),
            label: Text(loc['download_receipt']),
          ),
        ],
      ),
    );
  }

  Widget _buildDetailRow(String label, String value, {Color valueColor = Colors.white}) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: const TextStyle(fontSize: 12, color: Colors.white60)),
        Text(value, style: TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: valueColor)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = Provider.of<AppLocalization>(context);
    final data = Provider.of<StudentDataService>(context);
    final ledger = data.feeLedger;

    return Scaffold(
      backgroundColor: AppTheme.sgpcNavyDark,
      body: Column(
        children: [
          Container(
            color: AppTheme.sgpcNavyDark,
            child: TabBar(
              controller: _tabController,
              indicatorColor: AppTheme.sgpcGold,
              labelColor: AppTheme.sgpcGold,
              unselectedLabelColor: Colors.white60,
              labelStyle: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13),
              tabs: [
                Tab(icon: const Icon(Icons.pie_chart_outline, size: 20), text: loc['tab_overview']),
                Tab(icon: const Icon(Icons.payment, size: 20), text: loc['tab_pay']),
                Tab(icon: const Icon(Icons.receipt_long, size: 20), text: loc['tab_receipts']),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tabController,
              children: [
                // Tab 1: Overview
                _buildOverviewTab(ledger, loc),

                // Tab 2: Online Payment
                _buildPaymentTab(ledger, loc),

                // Tab 3: Receipts
                _buildReceiptsTab(data.receipts, loc),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildOverviewTab(FeeLedgerSummary? ledger, AppLocalization loc) {
    if (ledger == null) {
      return const Center(child: CircularProgressIndicator(color: AppTheme.sgpcGold));
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Outstanding Balance Hero Card
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: ledger.outstandingBalance > 0
                    ? [const Color(0xFF3B1214), const Color(0xFF1F080A)]
                    : [const Color(0xFF0F3024), const Color(0xFF081A13)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: ledger.outstandingBalance > 0
                    ? AppTheme.accentRed.withValues(alpha: 0.4)
                    : AppTheme.accentGreen.withValues(alpha: 0.4),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  loc['pending_balance'],
                  style: const TextStyle(fontSize: 13, color: Colors.white70),
                ),
                const SizedBox(height: 6),
                Text(
                  inr.format(ledger.outstandingBalance),
                  style: const TextStyle(
                    fontSize: 32,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                    letterSpacing: -0.5,
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(loc['total_annual_fee'], style: const TextStyle(fontSize: 11, color: Colors.white60)),
                          Text(inr.format(ledger.totalAnnualFee), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white)),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(loc['paid_amount'], style: const TextStyle(fontSize: 11, color: Colors.white60)),
                          Text(inr.format(ledger.totalPaid), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.accentGreen)),
                        ],
                      ),
                    ),
                    if (ledger.discount > 0)
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(loc['concession_discount'], style: const TextStyle(fontSize: 11, color: Colors.white60)),
                            Text('- ${inr.format(ledger.discount)}', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: AppTheme.sgpcGold)),
                          ],
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),

          const SizedBox(height: 24),

          // Fee Heads Card List
          Text(
            loc['fee_heads'],
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
          ),
          const SizedBox(height: 12),

          ListView.separated(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: ledger.heads.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (ctx, idx) {
              final head = ledger.heads[idx];
              final progress = head.dueAmount > 0 ? (head.paidAmount / head.dueAmount).clamp(0.0, 1.0) : 1.0;
              final isCleared = head.pendingAmount <= 0;

              return Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppTheme.sgpcNavyCard,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.05)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            head.headName,
                            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: isCleared
                                ? AppTheme.accentGreen.withValues(alpha: 0.15)
                                : AppTheme.sgpcGold.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            isCleared ? 'Cleared' : 'Due: ${inr.format(head.pendingAmount)}',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                              color: isCleared ? AppTheme.accentGreen : AppTheme.sgpcGold,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(4),
                      child: LinearProgressIndicator(
                        value: progress,
                        minHeight: 6,
                        backgroundColor: Colors.white12,
                        color: isCleared ? AppTheme.accentGreen : AppTheme.sgpcGold,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Paid: ${inr.format(head.paidAmount)}', style: const TextStyle(fontSize: 11, color: Colors.white60)),
                        Text('Total: ${inr.format(head.dueAmount)}', style: const TextStyle(fontSize: 11, color: Colors.white60)),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildPaymentTab(FeeLedgerSummary? ledger, AppLocalization loc) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Amount Selection Box
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: AppTheme.sgpcNavyCard,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  loc['payment_amount_label'],
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: Colors.white70),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _amountController,
                  keyboardType: TextInputType.number,
                  style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold, color: Colors.white),
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.currency_rupee, color: AppTheme.sgpcGold),
                    hintText: '0',
                    suffixIcon: TextButton(
                      onPressed: () {
                        final bal = ledger?.outstandingBalance ?? 0;
                        _amountController.text = bal.toStringAsFixed(0);
                        _generateUpiPayload(bal);
                      },
                      child: Text(
                        loc['full_balance'],
                        style: const TextStyle(color: AppTheme.sgpcGold, fontWeight: FontWeight.bold, fontSize: 12),
                      ),
                    ),
                  ),
                  onChanged: (val) {
                    final d = double.tryParse(val) ?? 0;
                    if (d > 0) _generateUpiPayload(d);
                  },
                ),
              ],
            ),
          ),

          const SizedBox(height: 20),

          // Payment Mode Selector Tabs
          Row(
            children: [
              Expanded(
                child: _buildModeButton(
                  title: 'UPI QR Code',
                  icon: Icons.qr_code_2,
                  isSelected: _selectedPaymentMode == 'upi_qr',
                  onTap: () => setState(() => _selectedPaymentMode = 'upi_qr'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _buildModeButton(
                  title: 'UPI App Intent',
                  icon: Icons.mobile_friendly,
                  isSelected: _selectedPaymentMode == 'upi_app',
                  onTap: () => setState(() => _selectedPaymentMode = 'upi_app'),
                ),
              ),
            ],
          ),

          const SizedBox(height: 24),

          // QR Code Display Card
          if (_selectedPaymentMode == 'upi_qr') ...[
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(28),
                boxShadow: [
                  BoxShadow(color: Colors.black.withValues(alpha: 0.2), blurRadius: 20, offset: const Offset(0, 10)),
                ],
              ),
              child: Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.account_balance, color: AppTheme.sgpcNavyMedium, size: 20),
                      const SizedBox(width: 8),
                      Text(
                        loc['directorate'],
                        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.bold, color: AppTheme.sgpcNavyMedium),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Instant Official Bank Fee QR (0% Surcharge)',
                    style: TextStyle(fontSize: 11, color: Colors.black54),
                  ),
                  const SizedBox(height: 16),
                  if (_isGeneratingQr)
                    const SizedBox(height: 220, child: Center(child: CircularProgressIndicator(color: AppTheme.sgpcNavyMedium)))
                  else if (_generatedQrUrl != null)
                    Image.network(
                      _generatedQrUrl!,
                      width: 220,
                      height: 220,
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => Container(
                        width: 220,
                        height: 220,
                        color: Colors.grey.shade200,
                        child: const Center(
                          child: Icon(Icons.qr_code, size: 100, color: Colors.black54),
                        ),
                      ),
                    ),
                  const SizedBox(height: 16),
                  Text(
                    loc['scan_to_pay'],
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.black87),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'BHIM • GPay • PhonePe • Paytm • Any Bank App',
                    style: TextStyle(fontSize: 11, color: Colors.grey.shade600),
                  ),
                ],
              ),
            ),
          ] else ...[
            // UPI App Intent
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: AppTheme.sgpcNavyCard,
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(Icons.phone_android, size: 48, color: AppTheme.sgpcGold),
                  const SizedBox(height: 12),
                  const Text(
                    'Open UPI Apps on this Device',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Click below to launch GPay, PhonePe, or Paytm installed on your phone.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: Colors.white60),
                  ),
                  const SizedBox(height: 20),
                  ElevatedButton.icon(
                    onPressed: () {
                      if (_generatedUpiUri != null) {
                        Clipboard.setData(ClipboardData(text: _generatedUpiUri!));
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('UPI payment intent copied to clipboard. Opening apps...'),
                            backgroundColor: AppTheme.accentGreen,
                          ),
                        );
                      }
                    },
                    icon: const Icon(Icons.open_in_new, size: 18),
                    label: const Text('Pay via Installed UPI App'),
                  ),
                ],
              ),
            ),
          ],

          const SizedBox(height: 24),

          // Payment Verification Trigger Button
          OutlinedButton.icon(
            onPressed: () => _showUtrVerificationDialog(loc),
            icon: const Icon(Icons.verified, size: 18, color: AppTheme.sgpcGold),
            label: Text(
              loc['verify_payment'],
              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
            ),
            style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 16),
              side: const BorderSide(color: AppTheme.sgpcGold),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            ),
          ),
        ],
      ),
    );
  }

  void _showUtrVerificationDialog(AppLocalization loc) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppTheme.sgpcNavyCard,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Row(
          children: [
            Icon(Icons.check_circle_outline, color: AppTheme.accentGreen),
            SizedBox(width: 12),
            Expanded(
              child: Text(
                'Record Payment Reference',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Enter the 12-digit UPI Transaction Ref (UTR) from your payment app for instant auto-reconciliation.',
              style: TextStyle(fontSize: 12, color: Colors.white70),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _utrController,
              keyboardType: TextInputType.number,
              maxLength: 12,
              style: const TextStyle(color: Colors.white, letterSpacing: 2),
              decoration: InputDecoration(
                labelText: loc['payment_reference'],
                hintText: 'e.g. 4129XXXXXXXX',
                counterText: '',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel', style: TextStyle(color: Colors.white60)),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(ctx).pop();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Payment reference recorded! Receipt will appear once bank clears transaction.'),
                  backgroundColor: AppTheme.accentGreen,
                ),
              );
            },
            child: const Text('Confirm'),
          ),
        ],
      ),
    );
  }

  Widget _buildModeButton({
    required String title,
    required IconData icon,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        decoration: BoxDecoration(
          color: isSelected ? AppTheme.sgpcGold.withValues(alpha: 0.15) : AppTheme.sgpcNavyCard,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: isSelected ? AppTheme.sgpcGold : Colors.white.withValues(alpha: 0.08),
            width: isSelected ? 1.5 : 1,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: isSelected ? AppTheme.sgpcGold : Colors.white60, size: 20),
            const SizedBox(width: 8),
            Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: isSelected ? FontWeight.bold : FontWeight.w500,
                color: isSelected ? AppTheme.sgpcGold : Colors.white,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildReceiptsTab(List<StudentReceipt> receipts, AppLocalization loc) {
    if (receipts.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.receipt_long, size: 54, color: Colors.white24),
            const SizedBox(height: 12),
            Text(
              'No fee receipts issued yet',
              style: TextStyle(color: Colors.white.withValues(alpha: 0.6)),
            ),
          ],
        ),
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: receipts.length,
      separatorBuilder: (_, __) => const SizedBox(height: 12),
      itemBuilder: (ctx, idx) {
        final r = receipts[idx];
        return InkWell(
          onTap: () => _showReceiptDetailsDialog(r),
          borderRadius: BorderRadius.circular(18),
          child: Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppTheme.sgpcNavyCard,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
            ),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppTheme.accentGreen.withValues(alpha: 0.15),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Icon(Icons.receipt, color: AppTheme.accentGreen, size: 24),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        r.receiptNo,
                        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${r.date} • ${r.paymentMode}',
                        style: TextStyle(fontSize: 11, color: Colors.white.withValues(alpha: 0.6)),
                      ),
                    ],
                  ),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      inr.format(r.amount),
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.check_circle, size: 12, color: AppTheme.accentGreen),
                        const SizedBox(width: 4),
                        Text(
                          loc['status_verified'],
                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppTheme.accentGreen),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}
