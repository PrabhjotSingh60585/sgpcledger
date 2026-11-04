const test = require('node:test');
const assert = require('node:assert/strict');

test('Inventory Pending Operations Desk calculation and queues logic', async (t) => {
    // 1. Pending GRN Calculation: Approved POs without GRN or received date
    const mockPOs = [
        { id: 'po-1', branchId: 'branch-1', status: 'Approved', storeDetails: undefined },
        { id: 'po-2', branchId: 'branch-1', status: 'Approved', storeDetails: { grnNumber: 'GRN-001', receivedAt: '2026-11-01' } },
        { id: 'po-3', branchId: 'branch-1', status: 'With Store', storeDetails: { grnNumber: '' } },
        { id: 'po-4', branchId: 'branch-1', status: 'Draft', storeDetails: undefined },
        { id: 'po-5', branchId: 'branch-2', status: 'Approved', storeDetails: undefined },
    ];

    const currentBranchId = 'branch-1';
    const isSuperAdmin = false;

    const pendingGRN = mockPOs.filter(po => {
        if (!isSuperAdmin && currentBranchId && po.branchId !== currentBranchId) return false;
        const isApprovedOrActive = ['Approved', 'With Store', 'Approved by Branch', 'Pending Final Branch Verification'].includes(po.status);
        const hasNoGRN = !po.storeDetails?.grnNumber || !po.storeDetails?.receivedAt;
        return isApprovedOrActive && hasNoGRN;
    });

    assert.equal(pendingGRN.length, 2, 'Should identify po-1 and po-3 as pending GRN for branch-1');
    assert.equal(pendingGRN[0].id, 'po-1');
    assert.equal(pendingGRN[1].id, 'po-3');

    // 2. Pending Reorder / Low Stock Calculation
    const mockStockItems = [
        { id: 's-1', name: 'Exercise Books 100pg', quantity: 15, reorderLevel: 50 },
        { id: 's-2', name: 'School Pen Blue', quantity: 200, reorderLevel: 50 },
    ];
    const mockStoreItems = [
        { id: 'st-1', name: 'A4 Printing Paper', quantity: 2, reorderLevel: 10 },
        { id: 'st-2', name: 'Whiteboard Marker', quantity: 30, reorderLevel: 15 },
    ];

    const combinedItems = [
        ...mockStockItems.map(i => ({ item: i, source: 'central' })),
        ...mockStoreItems.map(i => ({ item: i, source: 'branch' }))
    ];

    const pendingReorders = combinedItems.filter(({ item }) => item.quantity <= (item.reorderLevel || 0));
    assert.equal(pendingReorders.length, 2, 'Should flag s-1 and st-1 as requiring replenishment');
    assert.equal(pendingReorders[0].item.name, 'Exercise Books 100pg');
    assert.equal(pendingReorders[1].item.name, 'A4 Printing Paper');

    // 3. Pending Maintenance & Repair Returns Calculation
    const mockAssets = [
        { id: 'ast-1', name: 'School Bus 42 Seater', status: 'Under Maintenance', purchaseCost: 2800000 },
        { id: 'ast-2', name: 'Server Rack UPS', status: 'Active / In Use', purchaseCost: 45000 },
        { id: 'ast-3', name: 'Generator 25kVA', status: 'Under Maintenance', purchaseCost: 350000 },
    ];

    const pendingRepairs = mockAssets.filter(a => a.status === 'Under Maintenance');
    assert.equal(pendingRepairs.length, 2, 'Should detect 2 assets currently in workshop/repair');

    // 4. Total Pending Inventory Tasks Counter
    const totalPendingCount = pendingGRN.length + pendingReorders.length + pendingRepairs.length;
    assert.equal(totalPendingCount, 6, 'Total pending counter should accurately aggregate all 3 sub-queues (2+2+2=6)');
});

