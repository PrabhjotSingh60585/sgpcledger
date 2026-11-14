const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('Unified Communication Hub & Separate Tabs Verification', async (t) => {
  const commHubPath = path.resolve(__dirname, '../src/components/communication/communication-hub.tsx');
  const commPagePath = path.resolve(__dirname, '../src/app/dashboard/communication/page.tsx');
  const dispatchPagePath = path.resolve(__dirname, '../src/app/dashboard/dispatch/page.tsx');
  const messagingPagePath = path.resolve(__dirname, '../src/app/dashboard/messaging/page.tsx');
  const feedbackPagePath = path.resolve(__dirname, '../src/app/dashboard/feedback/page.tsx');
  const surveysPagePath = path.resolve(__dirname, '../src/app/dashboard/surveys/page.tsx');
  const sidebarPath = path.resolve(__dirname, '../src/components/layout/sidebar.tsx');

  const commHubCode = fs.readFileSync(commHubPath, 'utf8');
  const commPageCode = fs.readFileSync(commPagePath, 'utf8');
  const dispatchPageCode = fs.readFileSync(dispatchPagePath, 'utf8');
  const messagingPageCode = fs.readFileSync(messagingPagePath, 'utf8');
  const feedbackPageCode = fs.readFileSync(feedbackPagePath, 'utf8');
  const surveysPageCode = fs.readFileSync(surveysPagePath, 'utf8');
  const sidebarCode = fs.readFileSync(sidebarPath, 'utf8');

  await t.test('1. CommunicationHub component has unified navigation with 7 separate tabs', () => {
    assert.ok(commHubCode.includes("CommunicationTab ="), 'Must define CommunicationTab type');
    assert.ok(commHubCode.includes("'overview'"), 'Must include overview tab');
    assert.ok(commHubCode.includes("'messages'"), 'Must include messages tab');
    assert.ok(commHubCode.includes("'feedback'"), 'Must include feedback tab');
    assert.ok(commHubCode.includes("'surveys'"), 'Must include surveys tab');
    assert.ok(commHubCode.includes("'permissions_duties'"), 'Must include permissions_duties tab');
    assert.ok(commHubCode.includes("'dispatch'"), 'Must include dispatch tab');
  });

  await t.test('2. Child modules (MessagingHub, FeedbackGrievanceClient, SurveysClient, DispatchClient) are properly embedded', () => {
    assert.ok(commHubCode.includes('<MessagingHub />'), 'Must embed MessagingHub in messages tab');
    assert.ok(commHubCode.includes('<FeedbackGrievanceClient />'), 'Must embed FeedbackGrievanceClient in feedback tab');
    assert.ok(commHubCode.includes('<SurveysClient />'), 'Must embed SurveysClient in surveys tab');
    assert.ok(commHubCode.includes('<DispatchClient defaultInitialTab="inbox" />'), 'Must embed DispatchClient in dispatch tab');
  });

  await t.test('3. Notifications about new permission orders and duties are prominently surfaced', () => {
    assert.ok(commHubCode.includes('totalActionableOrders'), 'Must calculate total actionable orders');
    assert.ok(commHubCode.includes('Review Orders & Duties'), 'Must provide direct review shortcut');
    assert.ok(commHubCode.includes('HoDutyActionDialog'), 'Must provide duty action dialog');
    assert.ok(commHubCode.includes('DispatchPrintSlip'), 'Must provide printable order slip');
  });

  await t.test('4. All sub-routes seamlessly render CommunicationHub with appropriate initial tabs', () => {
    assert.ok(commPageCode.includes('<CommunicationHub />'), 'Communication page must render CommunicationHub');
    assert.ok(dispatchPageCode.includes('defaultInitialTab="dispatch"'), 'Dispatch page must preset dispatch tab');
    assert.ok(messagingPageCode.includes('defaultInitialTab="messages"'), 'Messaging page must preset messages tab');
    assert.ok(feedbackPageCode.includes('defaultInitialTab="feedback"'), 'Feedback page must preset feedback tab');
    assert.ok(surveysPageCode.includes('defaultInitialTab="surveys"'), 'Surveys page must preset surveys tab');
  });

  await t.test('5. Sidebar integrates Communication & Orders with 5 sub-navigation links', () => {
    assert.ok(sidebarCode.includes("href: '/dashboard/communication'"), 'Sidebar must link to communication hub');
    assert.ok(sidebarCode.includes("tab=messages"), 'Sidebar must have messages subitem');
    assert.ok(sidebarCode.includes("tab=feedback"), 'Sidebar must have feedback subitem');
    assert.ok(sidebarCode.includes("tab=surveys"), 'Sidebar must have surveys subitem');
    assert.ok(sidebarCode.includes("tab=permissions_duties"), 'Sidebar must have permissions & duties subitem');
    assert.ok(sidebarCode.includes("tab=dispatch"), 'Sidebar must have dispatch subitem');
  });
  
  await t.test('6. Communication dashboard exposes a direct compose-email shortcut', () => {
    assert.ok(commHubCode.includes('Compose Email'), 'Must provide a top-level Compose Email action');
    assert.ok(commHubCode.includes('openComposeOnMount'), 'Must open the compose dialog directly');
    assert.ok(commHubCode.includes('setOpenComposeOnMount(true)'), 'Quick action must request composer opening');
  });

  await t.test('7. Gmail compose form supports CC, BCC and attachments', () => {
    const gmailHubPath = path.resolve(__dirname, '../src/components/gmail/gmail-communication-hub.tsx');
    const gmailHubCode = fs.readFileSync(gmailHubPath, 'utf8');
    assert.ok(gmailHubCode.includes('composeCc'), 'Must support CC recipients');
    assert.ok(gmailHubCode.includes('composeBcc'), 'Must support BCC recipients');
    assert.ok(gmailHubCode.includes('composeAttachments'), 'Must support file attachments');
    assert.ok(gmailHubCode.includes('attachments: composeAttachments'), 'Must send attachments through Gmail API');
  });

});

