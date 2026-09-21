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
  
  let changed = false;
  if (!content.includes('currentUser,')) {
      content = content.replace(/}\s*=\s*useData\(\)/, '  currentUser,\n} = useData()');
      changed = true;
  }
  if (!content.includes('currentUserProfile')) {
      content = content.replace(/}\s*=\s*useData\(\)/, '  currentUserProfile,\n} = useData()');
      changed = true;
  }
  
  if (changed) {
      fs.writeFileSync(file, content, 'utf8');
      console.log('Fixed', file);
  }
});
console.log('Done fixing useData definitions.');
