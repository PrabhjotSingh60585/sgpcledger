const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

describe('Directorate Command Deck & Executive Notice Serving Suite', () => {
  const servicePath = path.join(__dirname, '..', 'src', 'lib', 'directorate-notice-service.ts');
  const deckComponentPath = path.join(__dirname, '..', 'src', 'components', 'executive', 'directorate-command-deck.tsx');
  const executiveClientPath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'executive', 'executive-dashboard-client.tsx');
  const headOfficePagePath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'head-office', 'page.tsx');
  const assistantDirectorPagePath = path.join(__dirname, '..', 'src', 'app', 'dashboard', 'assistant-director', 'page.tsx');
  const typesPath = path.join(__dirname, '..', 'src', 'lib', 'types.ts');
  const dataContextPath = path.join(__dirname, '..', 'src', 'context', 'data-context.tsx');

  test('1. Types & DataContext: DirectorateQuery, DirectorateNotice, and isHeadOffice exported', () => {
    const typesCode = fs.readFileSync(typesPath, 'utf8');
    assert.match(typesCode, /export interface DirectorateQuery/, 'DirectorateQuery interface must be declared');
    assert.match(typesCode, /export interface DirectorateNotice/, 'DirectorateNotice interface must be declared');

    const dataCode = fs.readFileSync(dataContextPath, 'utf8');
    assert.match(dataCode, /isHeadOffice:\s*boolean;/, 'isHeadOffice must be declared in DataContextType');
    assert.match(dataCode, /isHeadOffice,\s*enabledFeatures/, 'isHeadOffice must be in DataContext value');
  });

  test('2. Directorate Notice Service: reference number generator and PDF generation logic', () => {
    const serviceCode = fs.readFileSync(servicePath, 'utf8');
    assert.match(serviceCode, /export function generateNoticeReferenceNumber/, 'Must export generateNoticeReferenceNumber');
    assert.match(serviceCode, /export function generateQueryReferenceNumber/, 'Must export generateQueryReferenceNumber');
    assert.match(serviceCode, /export async function submitDirectorateQuery/, 'Must export submitDirectorateQuery');
    assert.match(serviceCode, /export async function serveDirectorateNotice/, 'Must export serveDirectorateNotice');
    assert.match(serviceCode, /export function generateDirectorateNoticePdf/, 'Must export generateDirectorateNoticePdf');

    // Verify DAK Outward integration
    assert.match(serviceCode, /dispatch_letters/, 'Directorate Notice must mirror into dispatch_letters');
    assert.match(serviceCode, /SGPC\/DES\/2026-27\//, 'Reference must follow official Directorate naming');
  });

  test('3. Directorate Command Deck Component: financial & academic at a glance, query dialog, and notice server', () => {
    const deckCode = fs.readFileSync(deckComponentPath, 'utf8');

    // Verify at a glance KPIs
    assert.match(deckCode, /Total Revenue \(ਆਮਦਨ\)/, 'Command deck must have revenue KPI');
    assert.match(deckCode, /Total Expenditure \(ਖਰਚ\)/, 'Command deck must have expenditure KPI');
    assert.match(deckCode, /Net Surplus \/ Deficit/, 'Command deck must have net surplus/deficit KPI');
    assert.match(deckCode, /Student Strength/, 'Command deck must have student strength KPI');

    // Verify matrix comparing students, faculty, collections, burn, sanctions
    assert.match(deckCode, /branchMatrixData\.map/, 'Vitality matrix must map over all branches');
    assert.match(deckCode, /branch\.studentCount/, 'Matrix must display student count');
    assert.match(deckCode, /branch\.teacherCount/, 'Matrix must display teacher count');
    assert.match(deckCode, /branch\.totalFeesCollected/, 'Matrix must display fee collection');
    assert.match(deckCode, /branch\.totalOperatingExp/, 'Matrix must display operating expenditure');

    // Verify inspect, query, and serve notice action triggers
    assert.match(deckCode, /setInspectBranchModal/, 'Matrix must have Inspect Data action');
    assert.match(deckCode, /setRaiseQueryModal/, 'Matrix must have Question / Raise Query action');
    assert.match(deckCode, /setServeNoticeModal/, 'Matrix must have Serve Notice action');

    // Verify dialogs and submit functions
    assert.match(deckCode, /handleExecuteRaiseQuery/, 'Must implement query submission');
    assert.match(deckCode, /handleExecuteServeNotice/, 'Must implement notice serving');
    assert.match(deckCode, /generateDirectorateNoticePdf/, 'Must support instant official PDF generation');
  });

  test('4. Executive Dashboard Client: mounts DirectorateCommandDeck and authorizes Directorate & Head Office roles', () => {
    const execCode = fs.readFileSync(executiveClientPath, 'utf8');

    assert.match(execCode, /<DirectorateCommandDeck portalRole=\{portalRole\} \/>/, 'Must mount DirectorateCommandDeck in executive client');
    assert.match(execCode, /<TabsTrigger value="directorate"/, 'Directorate tab must be a primary tab trigger');
    assert.match(execCode, /currentUserProfile\?\.role !== 'head_office'/, 'Access guard must allow head_office role');
    assert.match(execCode, /isHeadOffice/, 'Access guard must evaluate isHeadOffice');
  });

  test('5. Head Office & Assistant Director Dashboards: seamlessly integrated with DirectorateCommandDeck', () => {
    const headOfficeCode = fs.readFileSync(headOfficePagePath, 'utf8');
    assert.match(headOfficeCode, /forcedRole="head_office"/, 'Head Office page must render executive suite with forcedRole="head_office"');

    const assistantDirCode = fs.readFileSync(assistantDirectorPagePath, 'utf8');
    assert.match(assistantDirCode, /forcedRole="assistant_director"/, 'Assistant Director page must render executive suite with forcedRole="assistant_director"');
  });
});
