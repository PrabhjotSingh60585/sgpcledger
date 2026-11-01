/**
 * SGPC Ledger 2.0 — Phase 8: Administration & Institutional Operations
 * Verification Suite for Employee Leaves, Store Ledger & Minimum Reorder Alerts,
 * Fixed Assets Depreciation, Fleet Management, Library Fines, and Dispatch.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

/* ========================================================================= */
/* 1. Leave Management & Balance Accounting                                  */
/* ========================================================================= */

test('Administration: Leave deduction correctly debits appropriate leave balance', () => {
  const deductLeaveBalance = (currentBalances, leaveType, daysRequested) => {
    const available = currentBalances[leaveType] ?? 0;
    if (available < daysRequested) {
      return { allowed: false, error: `Insufficient ${leaveType} balance. Requested: ${daysRequested}, Available: ${available}` };
    }
    return {
      allowed: true,
      updatedBalances: {
        ...currentBalances,
        [leaveType]: available - daysRequested,
      },
    };
  };

  const initial = { Casual: 12, Medical: 10, Earned: 15 };

  // Valid 2-day casual leave
  const res1 = deductLeaveBalance(initial, 'Casual', 2);
  assert.equal(res1.allowed, true);
  assert.equal(res1.updatedBalances.Casual, 10);

  // Insufficient medical leave (requested 12, available 10)
  const res2 = deductLeaveBalance(initial, 'Medical', 12);
  assert.equal(res2.allowed, false);
  assert.match(res2.error, /Insufficient Medical balance/);
});

/* ========================================================================= */
/* 2. Store & Inventory Ledger (FIFO & Minimum Reorder Alerts)              */
/* ========================================================================= */

test('Administration: Store inventory receipt and issue maintains accurate balance and flags re-order alerts', () => {
  const processStockTransaction = (item, type, quantity) => {
    let newQty = item.quantity;
    if (type === 'RECEIPT') newQty += quantity;
    else if (type === 'ISSUE') {
      if (quantity > newQty) throw new Error(`Stock deficit: Cannot issue ${quantity} units (Available: ${newQty})`);
      newQty -= quantity;
    }
    const isBelowReorder = newQty <= item.minReorderLevel;
    return {
      ...item,
      quantity: newQty,
      isBelowReorder,
      reorderAlert: isBelowReorder ? `Re-order required! Current stock ${newQty} is at or below threshold ${item.minReorderLevel}` : null,
    };
  };

  const a4Paper = {
    id: 'item_a4_paper',
    name: 'A4 Printing Paper (Reams)',
    quantity: 50,
    minReorderLevel: 20,
    unitPrice: 280,
  };

  // Issue 20 units -> 30 remaining (above 20 threshold)
  const step1 = processStockTransaction(a4Paper, 'ISSUE', 20);
  assert.equal(step1.quantity, 30);
  assert.equal(step1.isBelowReorder, false);

  // Issue 15 units -> 15 remaining (below 20 threshold -> alert triggered)
  const step2 = processStockTransaction(step1, 'ISSUE', 15);
  assert.equal(step2.quantity, 15);
  assert.equal(step2.isBelowReorder, true);
  assert.match(step2.reorderAlert, /Re-order required/);

  // Attempting to issue 20 when only 15 exist throws deficit error
  assert.throws(() => processStockTransaction(step2, 'ISSUE', 20), /Stock deficit/);
});

/* ========================================================================= */
/* 3. Fixed Asset Depreciation Calculation (Straight Line & WDV)             */
/* ========================================================================= */

test('Administration: Fixed Asset depreciation calculates Straight-Line and Written Down Value accurately', () => {
  const calculateStraightLineDepreciation = (cost, salvageValue, usefulLifeYears) => {
    const depreciableAmount = Math.max(0, cost - salvageValue);
    const annualDepreciation = depreciableAmount / usefulLifeYears;
    return Math.round(annualDepreciation);
  };

  const calculateWdvDepreciation = (openingBookValue, ratePercentage) => {
    const depreciation = (openingBookValue * ratePercentage) / 100;
    const closingBookValue = Math.max(0, openingBookValue - depreciation);
    return {
      depreciation: Math.round(depreciation),
      closingBookValue: Math.round(closingBookValue),
    };
  };

  // Straight line: Bus purchased for 25,00,000, salvage 5,00,000, life 10 years => 2,00,000 / year
  assert.equal(calculateStraightLineDepreciation(2500000, 500000, 10), 200000);

  // WDV: Computer Lab equipment 5,00,000 at 40% rate => Dep: 2,00,000, Closing: 3,00,000
  const compWdv = calculateWdvDepreciation(500000, 40);
  assert.equal(compWdv.depreciation, 200000);
  assert.equal(compWdv.closingBookValue, 300000);
});

/* ========================================================================= */
/* 4. Fleet Management & Fuel Efficiency                                     */
/* ========================================================================= */

test('Administration: Vehicle fuel log accurately calculates mileage (km/L) and maintenance intervals', () => {
  const calculateFuelEfficiency = (startKm, endKm, fuelLiters) => {
    if (fuelLiters <= 0) return 0;
    const distance = Math.max(0, endKm - startKm);
    return Number((distance / fuelLiters).toFixed(2));
  };

  // Bus traveled 450 km on 90 liters of diesel => 5.0 km/L
  assert.equal(calculateFuelEfficiency(12500, 12950, 90), 5.0);

  // Maintenance alert when odometer exceeds next scheduled service km
  const isMaintenanceDue = (currentKm, nextServiceKm) => currentKm >= nextServiceKm;
  assert.equal(isMaintenanceDue(12950, 13000), false);
  assert.equal(isMaintenanceDue(13050, 13000), true);
});

/* ========================================================================= */
/* 5. Library Management & Overdue Fines                                     */
/* ========================================================================= */

test('Administration: Library book borrowing and overdue fine calculation enforces grace period', () => {
  const calculateLibraryFine = (dueDateStr, returnDateStr, dailyFineRate = 5, graceDays = 0) => {
    const due = new Date(dueDateStr);
    const returned = new Date(returnDateStr);
    const diffTime = returned.getTime() - due.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= graceDays) return 0;
    const overdueDays = diffDays - graceDays;
    return overdueDays * dailyFineRate;
  };

  // Returned on time -> Rs. 0
  assert.equal(calculateLibraryFine('2026-03-10', '2026-03-09'), 0);
  assert.equal(calculateLibraryFine('2026-03-10', '2026-03-10'), 0);

  // Returned 4 days late with Rs. 5/day -> Rs. 20
  assert.equal(calculateLibraryFine('2026-03-10', '2026-03-14', 5, 0), 20);

  // Returned 4 days late with 2 grace days -> 2 days fine = Rs. 10
  assert.equal(calculateLibraryFine('2026-03-10', '2026-03-14', 5, 2), 10);
});

/* ========================================================================= */
/* 6. Document Dispatch & Receipt Register                                   */
/* ========================================================================= */

test('Administration: Dispatch & Receipt registry generates sequential reference numbers', () => {
  const generateDispatchReference = (branchCode, type, sequenceNumber, financialYear) => {
    const padSeq = String(sequenceNumber).padStart(4, '0');
    const prefix = type === 'DISPATCH' ? 'DSP' : 'RCT';
    return `SGPC/${branchCode}/${prefix}/${financialYear}/${padSeq}`;
  };

  const ref1 = generateDispatchReference('NABHA', 'DISPATCH', 14, '2026-27');
  assert.equal(ref1, 'SGPC/NABHA/DSP/2026-27/0014');

  const ref2 = generateDispatchReference('NABHA', 'RECEIPT', 5, '2026-27');
  assert.equal(ref2, 'SGPC/NABHA/RCT/2026-27/0005');
});

