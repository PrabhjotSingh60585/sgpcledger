const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

test('BASKPS registration payment initiation is tied to the pinned branch and published fee', () => {
  const source = read('src/app/api/public/schools/baba-ajapal-singh/admission-registration-payments/route.ts');
  assert.match(source, /getBaskpsPublishedConfig/);
  assert.match(source, /BASKPS_PRIMARY_BRANCH_ID/);
  assert.match(source, /storedPhone !== phone/);
  assert.match(source, /admissionRegistrationFee/);
  assert.match(source, /admission_registration_payments/);
  assert.match(source, /createRazorpayOrder/);
  assert.match(source, /createCoupiPaymentSession/);
  assert.match(source, /checkRateLimit/);
  assert.match(source, /razorpayExplicitlyEnabled/);
  assert.match(source, /coupiExplicitlyEnabled/);
  assert.match(source, /return available\[0\]/);
  assert.match(source, /pending\.gateway === 'razorpay'/);
  assert.match(source, /providerPaymentId\.startsWith\('cpi_'\)/);
});

test('Razorpay registration verification requires a captured provider payment and exact order amount', () => {
  const source = read('src/app/api/public/schools/baba-ajapal-singh/admission-registration-payments/verify/route.ts');
  assert.match(source, /verifyRazorpaySignature/);
  assert.match(source, /verification\.status !== 'captured'/);
  assert.match(source, /verification\.amountPaise !== Number\(payment\.amountPaise\)/);
  assert.match(source, /BASKPS_PRIMARY_BRANCH_ID/);
  assert.match(source, /runTransaction/);
  assert.doesNotMatch(source, /providerSignature: signature/);
});

test('COUPI registration webhook path checks signed event metadata and amount correlation', () => {
  const source = read('src/app/api/coupi/webhook/route.ts');
  assert.match(source, /verifyCoupiWebhookSignature/);
  assert.match(source, /baskps_admission_registration/);
  assert.match(source, /receivedAmountPaise !== expectedAmountPaise/);
  assert.match(source, /coupi_webhook_deliveries/);
  assert.match(source, /BASKPS_PRIMARY_BRANCH_ID/);
  assert.match(source, /registrationDoc\.id\.slice/);
});

test('public status endpoint exposes only status, receipt and amount', () => {
  const source = read('src/app/api/public/schools/baba-ajapal-singh/admission-registration-payments/status/route.ts');
  assert.match(source, /admission_registration_payments/);
  assert.match(source, /status: String\(data\.status/);
  assert.doesNotMatch(source, /studentName|parentName|phone:/);
  assert.match(source, /getCoupiPaymentStatus/);
  assert.match(source, /providerStatus === 'SUCCESS'/);
  assert.match(source, /providerAmountPaise === Number\(data\.amountPaise\)/);
});

test('BASKPS client starts checkout only after a successful enquiry and verifies Razorpay result', () => {
  const api = read('js/erp-api.js');
  const app = read('js/app.js');
  assert.match(api, /registrationPayments/);
  assert.match(api, /registrationPaymentVerify/);
  assert.match(api, /registrationPaymentStatus/);
  assert.match(app, /Pay Admission Registration Fee/);
  assert.match(app, /registrationPaymentVerify/);
  assert.match(app, /razorpay_signature/);
  assert.match(app, /registrationPaymentStatus/);
});
