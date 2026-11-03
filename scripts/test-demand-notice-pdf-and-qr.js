const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Fee Demand Notice Desk - School Name, Payment Portal QR & PDF Download', async (t) => {
  const file = fs.readFileSync(path.resolve(__dirname, '../src/components/fees/defaulters-demand-notices-tab.tsx'), 'utf8');

  await t.test('1. Resolves dynamic institutional school name and avoids hardcoded Nabha fallback only', () => {
    assert(file.includes('getStudentSchoolName'), 'Must have getStudentSchoolName resolver');
    assert(file.includes('resolveAuthenticatedBranchName'), 'Must use resolveAuthenticatedBranchName');
    assert(file.includes('resolvedSchoolName'), 'Must compute resolvedSchoolName');
    // Notice header must include SGPC Directorate & resolved school name
    assert(file.includes('Shiromani Gurdwara Parbandhak Committee, Sri Amritsar Sahib'), 'Must feature authoritative SGPC Sri Amritsar Sahib heading');
    assert(file.includes('🏛️ {resolvedSchoolName}'), 'Must display resolvedSchoolName in modal banner');
  });

  await t.test('2. Original Payment Portal QR is generated for student fee payments', () => {
    assert(file.includes('getPaymentPortalUrl'), 'Must construct official student payment portal URL');
    assert(file.includes('/pay/${student.id}'), 'Payment portal must route to /pay/[studentId]');
    assert(file.includes('generateQrDataUrl(portalUrl'), 'Must generate QR data URL pointing to payment portal URL');
    assert(file.includes('noticeQrUrl'), 'Must bind QR data URL to modal state');
    assert(file.includes('handleCopyPortalLink'), 'Must provide 1-click Copy Portal Link action');
    assert(file.includes('Open Fee Portal'), 'Must provide direct link to open the fee portal');
  });

  await t.test('3. Download Demand Notice as PDF with embedded QR code and breakdown table', () => {
    assert(file.includes('handleDownloadNoticePdf'), 'Must implement handleDownloadNoticePdf');
    assert(file.includes('new jsPDF'), 'Must initialize jsPDF document');
    assert(file.includes('doc.addImage(qrDataUrl'), 'Must embed QR code image into PDF document');
    assert(file.includes('Session Fee Allocation'), 'Must include fee allocation description in table');
    assert(file.includes('NET OVERDUE BALANCE TO REMIT'), 'Must include net overdue balance in table');
    assert(file.includes('ACCOUNTS SUPERINTENDENT'), 'Must include Accounts Superintendent signature block');
    assert(file.includes('PRINCIPAL / HEAD OF INSTITUTION'), 'Must include Principal signature block');
    assert(file.includes('Download Notice (PDF)'), 'Modal footer must include Download Notice (PDF) button');
    assert(file.includes('title="Download Official Demand Notice PDF"'), 'Defaulters table row must include 1-click PDF download button');
  });
});
