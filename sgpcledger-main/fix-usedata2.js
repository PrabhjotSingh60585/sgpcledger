const fs = require('fs');

const files = [
  'src/app/dashboard/bank-statement/page.tsx',
  'src/app/dashboard/dispatch/dispatch-client.tsx',
  'src/app/dashboard/dispatch/letter-editor.tsx',
  'src/app/dashboard/help/page.tsx',
  'src/app/dashboard/reports/attendance-sheet/page.tsx',
  'src/app/dashboard/reports/bills/page.tsx',
  'src/app/dashboard/reports/employee-list/page.tsx',
  'src/app/dashboard/reports/increments/page.tsx',
  'src/app/dashboard/reports/salary-audit/page.tsx',
  'src/app/dashboard/reports/salary-bill/page.tsx',
  'src/app/dashboard/salary/salary-bill/page.tsx',
  'src/app/dashboard/stock/stock-ledger-tab.tsx',
  'src/app/dashboard/store/store-ledger-tab.tsx',
  'src/components/fees/reports-hub.tsx',
  'src/app/dashboard/budgets/budgets-client.tsx',
  'src/app/dashboard/reports/advance-summary/page.tsx',
  'src/app/dashboard/reports/budget-summary/page.tsx',
  'src/app/dashboard/reports/class-fee-summary/page.tsx',
  'src/app/dashboard/reports/opening-balances/page.tsx',
  'src/app/dashboard/reports/outstanding-advances/page.tsx',
  'src/app/dashboard/reports/pending-payments/page.tsx',
  'src/app/dashboard/sarai/sarai-client.tsx'
];

files.forEach(file => {
  if (!fs.existsSync(file)) return;
  let content = fs.readFileSync(file, 'utf8');
  
  // extract useData block
  const match = content.match(/const\s+\{([^}]*)\}\s*=\s*useData\(\)/);
  if (match) {
    let destructuringBlock = match[1];
    let changed = false;
    
    if (!destructuringBlock.includes('currentUser')) {
       destructuringBlock += '  currentUser,\n';
       changed = true;
    }
    
    // Check carefully for currentUserProfile
    if (!destructuringBlock.match(/\bcurrentUserProfile\b/)) {
       destructuringBlock += '  currentUserProfile,\n';
       changed = true;
    }

    if (changed) {
       content = content.replace(match[0], `const {${destructuringBlock}} = useData()`);
       fs.writeFileSync(file, content, 'utf8');
       console.log('Fixed specifically inside useData block:', file);
    }
  }
});
console.log('Done fixing useData definitions block specifically.');
