const fs = require('fs');
const path = require('path');

// Fix 1: Tally integration page - fix auto-mode detection
const tallyPagePath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'accounts', 'tally-integration', 'page.tsx');
let content = fs.readFileSync(tallyPagePath, 'utf8');

// Fix handleProcessFile: change BOTH to OPENING_BALANCES_ONLY when no vouchers
content = content.replace(
  "        if (vchs.length === 0 && ldgs.length > 0) {\r\n          setImportMode('BOTH');\r\n        }",
  "        if (vchs.length === 0 && ldgs.length > 0) {\r\n          // Auto-switch to Opening Balances Only — file has only master heads (Chart of Accounts)\r\n          setImportMode('OPENING_BALANCES_ONLY');\r\n        }"
);

// Fix handleFetchAllFromTally: same auto-mode fix
content = content.replace(
  "        if (parsed.vouchers.length === 0 && parsed.ledgers.length > 0) {\r\n          setImportMode('BOTH');\r\n        }",
  "        if (parsed.vouchers.length === 0 && parsed.ledgers.length > 0) {\r\n          // Auto-switch to Opening Balances Only — file has only master heads\r\n          setImportMode('OPENING_BALANCES_ONLY');\r\n        }"
);

// Fix Import Mode select: add descriptive label and rename option
// Change the HISTORICAL_TRANSACTIONS label from "Historical Transactions & Vouchers" to be more descriptive
// and fix BOTH to be clearer
content = content.replace(
  `                            <SelectItem value="HISTORICAL_TRANSACTIONS">Historical Transactions &amp; Vouchers</SelectItem>\r\n                            <SelectItem value="OPENING_BALANCES_ONLY">Opening Balances Only</SelectItem>\r\n                            <SelectItem value="BOTH">Both (Opening Balances + Vouchers)</SelectItem>`,
  `                            <SelectItem value="HISTORICAL_TRANSACTIONS">Historical Transactions &amp; Vouchers</SelectItem>\r\n                            <SelectItem value="OPENING_BALANCES_ONLY">📦 Opening Balances / Chart of Accounts Only</SelectItem>\r\n                            <SelectItem value="BOTH">Both (Opening Balances + Vouchers)</SelectItem>`
);

// Fix the incompatibility warning banner — update existing blue info box to also warn when mode is HISTORICAL_TRANSACTIONS + 0 vouchers
// Find the section for the blue info box and enhance it
const oldInfoBox = `                        {rawVouchers.length === 0 && rawLedgers.length > 0 && (\r\n                          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center justify-between">\r\n                            <span className="font-semibold">\r\n                              💡 Master Data file detected ({rawLedgers.length} ledgers). Opening balances (Total: ₹{rawLedgers.reduce((s, l) => s + (l.openingBalance || 0), 0).toLocaleString('en-IN')}) will be imported into Chart of Accounts.\r\n                            </span>\r\n                          </div>\r\n                        )}`;

const newInfoBox = `                        {rawVouchers.length === 0 && rawLedgers.length > 0 && (\r\n                          <div className="space-y-2">\r\n                            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start justify-between gap-3">\r\n                              <span className="font-semibold">\r\n                                📦 Master Data file detected ({rawLedgers.length} ledger heads). Opening balances (Total: Rs. {rawLedgers.reduce((s, l) => s + (l.openingBalance || 0), 0).toLocaleString('en-IN')}) will be imported into Chart of Accounts.\r\n                              </span>\r\n                            </div>\r\n                            {importMode === 'HISTORICAL_TRANSACTIONS' && (\r\n                              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 flex items-center justify-between gap-3">\r\n                                <span className="font-semibold">⚠️ Mode Mismatch: &quot;Historical Transactions&quot; mode requires voucher data, but your file has 0 vouchers.</span>\r\n                                <button\r\n                                  onClick={() => setImportMode('OPENING_BALANCES_ONLY')}\r\n                                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-[10px] uppercase hover:bg-amber-500 transition-colors"\r\n                                >\r\n                                  Auto-Fix Mode\r\n                                </button>\r\n                              </div>\r\n                            )}\r\n                          </div>\r\n                        )}`;

content = content.replace(oldInfoBox, newInfoBox);

fs.writeFileSync(tallyPagePath, content, 'utf8');
console.log('Tally integration page fixed.');

// Verify changes
const verify = fs.readFileSync(tallyPagePath, 'utf8');
const hasOpeningBalancesOnly = verify.includes("setImportMode('OPENING_BALANCES_ONLY')");
const hasAutoFixMode = verify.includes('Auto-Fix Mode');
console.log('setImportMode OPENING_BALANCES_ONLY:', hasOpeningBalancesOnly);
console.log('Auto-Fix Mode banner:', hasAutoFixMode);

