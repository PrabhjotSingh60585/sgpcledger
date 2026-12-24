'use client';

import React, { useState } from 'react';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Sparkles, Loader2, CheckCircle2 } from 'lucide-react';
import { cacheOfflineUserCredentials } from '@/lib/offline-auth';

export function SeedDemoBranchButton() {
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUser } = useData();
  const [isSeeding, setIsSeeding] = useState(false);

  const handleSeedDemoBranch = async () => {
    setIsSeeding(true);
    try {
      // 1. Pre-register offline credentials for executive secretary account
      try {
        await cacheOfflineUserCredentials('secretaryeducationsgpc@gmail.com', 'Secretary@123', {
          uid: 'sgpc-executive-secretary-uid',
          email: 'secretaryeducationsgpc@gmail.com',
          displayName: 'Secretary (Education Directorate)',
          name: 'Secretary Central Education',
          role: 'executive',
          secondaryRole: 'executive',
          designation: 'Secretary, Directorate of Education, SGPC Ledger',
          status: 'active',
          twoFactorEnabled: false,
          branchId: undefined,
        });
      } catch (_) {}

      // 2. If Firestore is active, seed demo branch & transactional documents into cloud database
      if (db) {
        const batch = writeBatch(db);

        // A. Executive Secretary User Profile Document
        const execRef = doc(db, 'users', 'sgpc-executive-secretary-uid');
        batch.set(execRef, {
          uid: 'sgpc-executive-secretary-uid',
          email: 'secretaryeducationsgpc@gmail.com',
          displayName: 'Secretary (Education Directorate)',
          name: 'Secretary Central Education',
          role: 'executive',
          secondaryRole: 'executive',
          designation: 'Secretary, Directorate of Education, SGPC Ledger',
          status: 'active',
          twoFactorEnabled: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }, { merge: true });

        // B. Demo College & School Branches
        const demoBranchId = 'branch-sgpc-khalsa-college';
        const branchRef = doc(db, 'branches', demoBranchId);
        batch.set(branchRef, {
          id: demoBranchId,
          branchId: demoBranchId,
          branchName: 'Guru Nanak Khalsa College (Demo Campus)',
          branchType: 'School/College',
          contactEmail: 'khalsacollege.demo@sgpc.org',
          contactPhone: '+91 98765-43210',
          headOfBranch: 'Dr. Gurpreet Singh (Principal)',
          maxCashInHandLimit: 500000,
          monthlyDisbursementBudget: 2500000,
          maxStaffQuota: 120,
          status: 'active',
          city: 'Amritsar',
          createdAt: new Date().toISOString(),
          createdBy: currentUser?.uid || 'superadmin',
        }, { merge: true });

        // Also add branch user account for branch-level login / filtering
        const branchUserRef = doc(db, 'users', 'user-khalsa-college-demo');
        batch.set(branchUserRef, {
          uid: 'user-khalsa-college-demo',
          email: 'khalsacollege.demo@sgpc.org',
          displayName: 'Guru Nanak Khalsa College Desk',
          branchName: 'Guru Nanak Khalsa College (Demo Campus)',
          role: 'branch',
          status: 'active',
          branchId: demoBranchId,
          branchCode: 'KHALSA-COLLEGE',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        // C. Demo Student Fee Receipts (Fee Revenue)
        const receipt1Ref = doc(db, 'student_receipts', 'rcpt-demo-101');
        batch.set(receipt1Ref, {
          id: 'rcpt-demo-101',
          receiptNumber: 'RCPT-2026-0081',
          studentName: 'Harpreet Kaur',
          rollNo: 'MCA-2026-012',
          className: 'B.Sc Computer Science',
          amountPaid: 45000,
          paymentMode: 'Bank Transfer / NEFT',
          receiptDate: '2026-04-12',
          branchId: demoBranchId,
          status: 'Verified',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        const receipt2Ref = doc(db, 'student_receipts', 'rcpt-demo-102');
        batch.set(receipt2Ref, {
          id: 'rcpt-demo-102',
          receiptNumber: 'RCPT-2026-0082',
          studentName: 'Manmohan Singh',
          rollNo: 'BTECH-2026-044',
          className: 'B.Tech IT',
          amountPaid: 65000,
          paymentMode: 'Cheque',
          receiptDate: '2026-04-14',
          branchId: demoBranchId,
          status: 'Verified',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        // D. Demo Active Students
        const stu1Ref = doc(db, 'students', 'stu-demo-01');
        batch.set(stu1Ref, {
          id: 'stu-demo-01',
          name: 'Harpreet Kaur',
          rollNumber: 'MCA-2026-012',
          currentClass: 'B.Sc Computer Science',
          branchId: demoBranchId,
          status: 'Active',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        const stu2Ref = doc(db, 'students', 'stu-demo-02');
        batch.set(stu2Ref, {
          id: 'stu-demo-02',
          name: 'Manmohan Singh',
          rollNumber: 'BTECH-2026-044',
          currentClass: 'B.Tech IT',
          branchId: demoBranchId,
          status: 'Active',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        // E. Demo Staff / Employee Records
        const emp1Ref = doc(db, 'employees', 'emp-demo-01');
        batch.set(emp1Ref, {
          id: 'emp-demo-01',
          name: 'Prof. Jaswinder Singh',
          designation: 'Associate Professor (Computer Science)',
          department: 'Academic Faculty',
          branchId: demoBranchId,
          basicSalary: 68000,
          netSalary: 64200,
          status: 'Active',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        // F. Demo Verified Monthly Salary
        const sal1Ref = doc(db, 'salaries', 'sal-demo-2026-04');
        batch.set(sal1Ref, {
          id: 'sal-demo-2026-04',
          employeeId: 'emp-demo-01',
          employeeName: 'Prof. Jaswinder Singh',
          branchId: demoBranchId,
          month: '2026-04',
          netSalary: 64200,
          basicSalary: 68000,
          status: 'Approved',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        // G. Demo Expense / Vendor Bill
        const exp1Ref = doc(db, 'expenses', 'exp-demo-01');
        batch.set(exp1Ref, {
          id: 'exp-demo-01',
          description: 'Campus High-Speed Fiber Internet & Library Subscriptions',
          amount: 28500,
          date: '2026-04-10',
          branchId: demoBranchId,
          status: 'Approved',
          paymentMode: 'Bank Transfer',
          createdAt: new Date().toISOString(),
        }, { merge: true });

        // H. Demo Administrative Approval Requests for Executive & Admin Sanction
        const req1Ref = doc(db, 'approval_requests', 'req-demo-sanction-01');
        batch.set(req1Ref, {
          id: 'req-demo-sanction-01',
          module: 'Procurement',
          referenceTitle: 'Sanction for 30 Core i7 Workstations for AI & Robotics Lab',
          requestedByName: 'Dr. Gurpreet Singh (Principal)',
          branchId: demoBranchId,
          amount: 1850000,
          status: 'Pending',
          currentStepIndex: 1,
          history: [
            {
              stepNumber: 1,
              actorRole: 'Branch Manager / Principal',
              actorName: 'Dr. Gurpreet Singh',
              action: 'Submitted',
              comments: 'Requisition submitted for upcoming academic session AI curriculum accreditation.',
              timestamp: new Date().toISOString(),
            }
          ],
          createdAt: '2026-04-14',
          updatedAt: new Date().toISOString(),
        }, { merge: true });

        const req2Ref = doc(db, 'approval_requests', 'req-demo-sanction-02');
        batch.set(req2Ref, {
          id: 'req-demo-sanction-02',
          module: 'Advance',
          referenceTitle: 'Special Sports Meet & Inter-College Gatka Tournament Advance',
          requestedByName: 'Coach Baljit Singh',
          branchId: demoBranchId,
          amount: 150000,
          status: 'Pending',
          currentStepIndex: 1,
          history: [
            {
              stepNumber: 1,
              actorRole: 'Branch Accounts',
              actorName: 'Jasmeet Singh (Accountant)',
              action: 'Verified',
              comments: 'Advance budget verified under SGPC Ledger Sports Allocation Head.',
              timestamp: new Date().toISOString(),
            }
          ],
          createdAt: '2026-04-15',
          updatedAt: new Date().toISOString(),
        }, { merge: true });

        await batch.commit();
      }

      toast({
        title: 'Demo Branch & Executive Account Ready 🟢',
        description: 'Created "Guru Nanak Khalsa College (Demo Campus)" with live fee receipts, payroll, expenses, and pending approvals. Executive login: secretaryeducationsgpc@gmail.com / Secretary@123',
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Demo Seeding Notice',
        description: (err instanceof Error ? err.message : String(err)) || 'Offline credentials prepared. Firestore write completed where authorized.',
      });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleSeedDemoBranch}
      disabled={isSeeding}
      className="h-9 rounded-xl border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/20 text-amber-300 text-xs font-bold gap-1.5 shadow-sm transition-all"
      title="Create Demo School/College branch with simulated fee receipts, salaries, and approval requests for Executive Portal and Admin filtering"
    >
      {isSeeding ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
      ) : (
        <Sparkles className="h-3.5 w-3.5 text-amber-400" />
      )}
      <span>{isSeeding ? 'Creating Demo Branch...' : 'Seed Demo Branch & Data'}</span>
    </Button>
  );
}
