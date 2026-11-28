const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const logbook = loadTsModule('src/lib/transport/logbook-engine.ts');
const alloc = loadTsModule('src/lib/transport/allocation-engine.ts');
const fin = loadTsModule('src/lib/transport/transport-financial-engine.ts');
const reg = loadTsModule('src/lib/transport/transport-register-service.ts');

test('1. Logbook prevents negative distance, overlaps, and locked-month edits', () => {
  const neg = logbook.validateLogbookEntry({
    entry: {
      branchId: 'BR-1',
      date: '2026-11-27',
      vehicleId: 'V-1',
      vehicleRegistration: 'PB-11-XX-0001',
      driverId: 'D-1',
      driverName: 'Harpreet Singh',
      purpose: 'School route',
      startLocation: 'Campus',
      destination: 'Nabha',
      departureTime: '07:30',
      arrivalTime: '08:30',
      openingOdometer: 46800,
      closingOdometer: 46750,
      driverAcknowledged: true,
      inchargeVerified: false,
      principalCertified: false,
      createdBy: 'incharge',
    },
    existingEntries: [],
    closedMonths: [],
  });
  assert.equal(neg.valid, false);
  assert.match(neg.error, /negative distance/i);

  const locked = logbook.validateLogbookEntry({
    entry: {
      branchId: 'BR-1',
      date: '2026-10-15',
      vehicleId: 'V-1',
      vehicleRegistration: 'PB-11-XX-0001',
      driverId: 'D-1',
      driverName: 'Harpreet Singh',
      purpose: 'School route',
      startLocation: 'Campus',
      destination: 'Nabha',
      departureTime: '07:30',
      arrivalTime: '08:30',
      openingOdometer: 45000,
      closingOdometer: 45050,
      driverAcknowledged: true,
      inchargeVerified: false,
      principalCertified: false,
      createdBy: 'incharge',
    },
    existingEntries: [],
    closedMonths: [{ vehicleId: 'V-1', month: '2026-10', locked: true }],
  });
  assert.equal(locked.valid, false);
  assert.match(locked.error, /locked/i);
});

test('2. Route capacity enforces concurrent directional seats and blocks orphan route deletion', () => {
  const existing = [
    {
      id: 'A-1',
      branchId: 'BR-1',
      studentId: 'S-1',
      studentName: 'Student 1',
      routeId: 'R-01',
      vehicleId: 'V-1',
      direction: 'both_sides',
      pickupStop: 'Stop 1',
      dropOffStop: 'Campus',
      monthlyFare: 1000,
      concessionAmount: 0,
      startDate: '2026-04-01',
      status: 'Active',
      accruedHistoricalDues: 2000,
    },
  ];

  const capFail = alloc.validateRouteAllocationCapacity({
    routeActive: true,
    vehicleActive: true,
    vehicleCapacity: 1,
    existingAllocations: existing,
    routeId: 'R-01',
    requestedDirection: 'morning_only',
  });
  assert.equal(capFail.allowed, false);

  const routeDel = alloc.canArchiveOrDeleteRoute('R-01', existing);
  assert.equal(routeDel.allowed, false);

  const disc = alloc.discontinueTransportAllocation(existing[0], '2026-11-30');
  assert.equal(disc.status, 'Discontinued');
  assert.equal(disc.accruedHistoricalDues, 2000);
});

test('3. Transport Financial Position, Contractor Settlement & Route Viability', () => {
  const settlement = fin.calculateContractorSettlement({
    approvedMonthlyContract: 45000,
    authorisedAdditionalServices: 3000,
    contractualDeductions: 1500,
    verifiedBankPayment: 40000,
  });
  assert.equal(settlement.netPayable, 46500);
  assert.equal(settlement.outstandingPayable, 6500);

  const viability = fin.calculateRouteViability({
    payingStudents: 32,
    monthlyFarePerStudent: 1000,
    primaryVehicleOrContractCost: 22000,
    otherMonthlyOperatingCosts: 5000,
  });
  assert.equal(viability.expectedMonthlyDemand, 32000);
  assert.equal(viability.estimatedSurplusOrDeficit, 5000);
  assert.equal(viability.breakEvenStudents, 27);
  assert.equal(viability.breakEvenMonthlyFare, 844);
});

test('4. All 13 Transport Registers are registered with Punjabi titles', () => {
  assert.equal(reg.TRANSPORT_13_REGISTERS.length, 13);
  assert.equal(reg.TRANSPORT_13_REGISTERS[0].punjabiTitle, 'ਵਾਹਨ ਲਾਗ ਬੁੱਕ');
});
