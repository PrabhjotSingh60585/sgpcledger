const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('SGPC Ledger Enterprise User Manual - Verification Suite', async (t) => {
  await t.test('1. Enterprise User Manual PDF files exist with valid header and size', () => {
    const pdfPaths = [
      path.join(process.cwd(), 'docs', 'user-manual', 'SGPC_Ledger_Enterprise_User_Manual.pdf'),
      path.join(process.cwd(), 'public', 'SGPC_Ledger_Enterprise_User_Manual.pdf'),
      path.join(process.cwd(), 'public', 'SGPC_Ledger_Complete_Enterprise_User_Manual_English.pdf'),
    ];

    for (const p of pdfPaths) {
      assert.ok(fs.existsSync(p), `PDF file must exist at ${p}`);
      const stat = fs.statSync(p);
      assert.ok(stat.size > 1024 * 1024, `PDF file size (${stat.size} bytes) must exceed 1MB`);

      const fd = fs.openSync(p, 'r');
      const buf = Buffer.alloc(5);
      fs.readSync(fd, buf, 0, 5, 0);
      fs.closeSync(fd);
      assert.equal(buf.toString(), '%PDF-', `File at ${p} must have valid %PDF- magic bytes`);
    }
  });

  await t.test('2. Markdown User Manual exists and contains all updated ERP modules', () => {
    const mdPath = path.join(process.cwd(), 'docs', 'user-manual', 'USER_MANUAL.md');
    assert.ok(fs.existsSync(mdPath), 'USER_MANUAL.md must exist');
    const content = fs.readFileSync(mdPath, 'utf8');

    const expectedKeywords = [
      '/dashboard/accounts',
      'Dual-Entry',
      'Cash Book (ਰੋਕੜ ਵਹੀ)',
      'Day Book & Journal Vouchers (ਰੋਜ਼ਨਾਮਚਾ ਤੇ ਕੱਚਾ ਚਿੱਠਾ)',
      '12 specialized operational slides',
      'Directorate Spending Ceiling (₹5,000)',
      '/dashboard/fee-management',
      'COUPI Sovereign UPI',
      'Stage 1 (Setup Fee & Gateway Setup)',
      'SGPC Budget Engine',
      '61-Head Chart of Accounts',
      '13-Column Comparative Matrix',
      'ਵਿੱਤੀ ਸਹਾਇਤਾ',
      'ਨਾਮ ਖਾਤਾ',
      'ਪ੍ਰਵਾਨਿਤ',
      '/dashboard/dispatch',
      'ਆਮਦ ਡਾਕ',
      'ਜਾਵਕ ਡਾਕ',
      'ਡਾਇਰੀ ਰਜਿਸਟਰ',
      '/dashboard/communication',
      'Duty Orders',
      '/dashboard/inventory',
      'Goods Received Notes (GRN)',
      '/dashboard/salary',
      'Port 4370',
      'Pending Salaries Queue',
      '/dashboard/reports',
      '22+ live audit',
    ];

    for (const kw of expectedKeywords) {
      assert.ok(content.includes(kw), `USER_MANUAL.md must include keyword: "${kw}"`);
    }
  });

  await t.test('3. Real screenshot assets exist in public/manual/screenshots', () => {
    const screenshotDir = path.join(process.cwd(), 'public', 'manual', 'screenshots');
    assert.ok(fs.existsSync(screenshotDir), 'public/manual/screenshots directory must exist');

    const requiredScreenshots = [
      'portal_selection.png',
      'admin_portal.png',
      'branch_portal.png',
      'staff_portal.png',
      'executive_portal.png',
      'dashboard_overview.png',
      'banking_reconciliation.png',
      'bill_processing.png',
      'advances_workflow.png',
      'fee_collection.png',
      'budget_system.png',
      'budget_official_proforma.jpg',
      'dispatch_dak.png',
      'help_desk.png',
      'idcards_passes.png',
      'salary_management.png',
      'salary_setup.png',
      'salary_pending.png',
      'audit_records.png',
      'timetable_academics.png',
      'certificates_generator.png',
      'reports_audit.png',
      'user_management.png',
    ];

    for (const img of requiredScreenshots) {
      const p = path.join(screenshotDir, img);
      assert.ok(fs.existsSync(p), `Required screenshot ${img} must exist in public/manual/screenshots`);
      const stat = fs.statSync(p);
      assert.ok(stat.size > 10000, `Screenshot ${img} size (${stat.size} bytes) must be substantial`);
    }
  });

  await t.test('4. In-App User Manual route and client component are implemented', () => {
    const pagePath = path.join(process.cwd(), 'src', 'app', 'dashboard', 'user-manual', 'page.tsx');
    const clientPath = path.join(process.cwd(), 'src', 'app', 'dashboard', 'user-manual', 'user-manual-client.tsx');

    assert.ok(fs.existsSync(pagePath), 'src/app/dashboard/user-manual/page.tsx must exist');
    assert.ok(fs.existsSync(clientPath), 'src/app/dashboard/user-manual/user-manual-client.tsx must exist');

    const clientContent = fs.readFileSync(clientPath, 'utf8');
    assert.ok(clientContent.includes('/api/user-manual'), 'Client component must link to /api/user-manual PDF download');
    assert.ok(clientContent.includes('window.print()'), 'Client component must support print');
    assert.ok(clientContent.includes('CHAPTERS'), 'Client component must define CHAPTERS data');
  });

  await t.test('5. Sidebar, Header, and Help Page contain links to /dashboard/user-manual', () => {
    const sidebarContent = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'layout', 'sidebar.tsx'), 'utf8');
    const headerContent = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'layout', 'header.tsx'), 'utf8');
    const helpContent = fs.readFileSync(path.join(process.cwd(), 'src', 'app', 'dashboard', 'help', 'page.tsx'), 'utf8');

    assert.ok(sidebarContent.includes('/dashboard/user-manual'), 'Sidebar must include /dashboard/user-manual route');
    assert.ok(headerContent.includes('/dashboard/user-manual'), 'Header must include /dashboard/user-manual route');
    assert.ok(helpContent.includes('/dashboard/user-manual'), 'Help page must include /dashboard/user-manual route');
  });
});
