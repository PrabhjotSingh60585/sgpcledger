import type { Salary, Employee, SalaryStructure, EarningComponent, DeductionComponent } from '@/lib/types';
import { computePayableDays, resolveServiceWindow } from './payroll-policy';

export const calculateSalaryForEmployee = (
    employee: Employee,
    globalStructure: SalaryStructure | undefined,
    attendance: { totalDays: number; lwp: number; cl: number; ml: number; breakDays: number; od: number; hd: number },
    allStructures: SalaryStructure[],
    isRoundingOn: boolean = true,
    payrollDate: string = new Date().toISOString().split('T')[0]
  ): Partial<Salary> => {
    const totalDays = Math.max(0, Number(attendance.totalDays || 0));
    const lwp = Math.max(0, Number(attendance.lwp || 0));
    const breakDays = Math.max(0, Number(attendance.breakDays || 0));
    const od = Math.max(0, Number(attendance.od || 0));
    const hd = Math.max(0, Number(attendance.hd || 0));
    const roundValue = (num: number) => (isRoundingOn ? Math.round(num) : num);

    // Joining / contract dates are stored on the employee. Days outside the
    // service window are exempt from liability rather than scored as absence.
    const period = /^(\d{4})-(\d{2})/.exec(String(payrollDate || ''));
    const serviceWindow = period
      ? resolveServiceWindow(employee, Number(period[1]), Number(period[2]))
      : null;
    const payable = computePayableDays({
      monthDays: totalDays,
      serviceDays: serviceWindow ? serviceWindow.serviceDays : totalDays,
      lwp,
      breakDays,
      halfDays: hd
    });
    // OD is paid. LWP and break days are deducted once; HD is a separate half-day deduction.
    const payableDays = payable.payableDays;
    const prorationDays = payable.prorationDays;
    const prorate = (amount: number, isProrated: boolean) => {
      if (!isProrated) return amount;
      // A month fully outside the service window carries no liability.
      if (serviceWindow && payable.serviceDays === 0) return 0;
      return (amount / prorationDays) * payableDays;
    };

    if (employee.calculationSource === 'Monthly Rent' && (employee.fleet || []).length > 0) {
        let totalGross = 0;
        let totalTdsSum = 0;
        const fleetBreakdown: any[] = [];
        const deductions: DeductionComponent[] = [];

        (employee.fleet || []).forEach(van => {
            const vanAmount = Number(van.amount) || 0;
            const vanPayable = prorationDays > 0 ? roundValue((vanAmount / prorationDays) * payableDays) : 0;
            
            totalGross += vanPayable;
            
            let vanTds = 0;
            if (van.salaryStructureId) {
                const vanStructure = allStructures.find(s => s.id === van.salaryStructureId);
                const tdsComp = vanStructure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                if (tdsComp) {
                    vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (vanPayable * tdsComp.value / 100) : tdsComp.value);
                }
            } else if (employee.salaryStructureId) {
                const empStructure = allStructures.find(s => s.id === employee.salaryStructureId);
                const tdsComp = empStructure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                if (tdsComp) {
                    vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (vanPayable * tdsComp.value / 100) : tdsComp.value);
                }
            }
            if (!vanTds && vanPayable > 0) {
                vanTds = Math.round(vanPayable * 0.01);
            }
            totalTdsSum += vanTds;

            fleetBreakdown.push({
                vanNumber: van.vanNumber,
                routeNo: van.routeNo,
                amount: vanAmount,
                daysWorked: payableDays,
                amountPayable: vanPayable,
                tdsDeducted: vanTds,
                payableDays
            });
        });

        if (totalTdsSum > 0) {
            deductions.push({
                id: 'tds-rent',
                name: 'TDS (Rent 1%)',
                isCustom: true,
                value: totalTdsSum,
                calculationType: 'Fixed',
                isAttendanceBased: false
            });
        }

        const netPayable = totalGross - totalTdsSum;
        return {
            baseAmount: totalGross,
            payableDays,
            basicSalary: 0,
            grossSalary: totalGross,
            netSalary: netPayable,
            earnings: [],
            deductions,
            fleetBreakdown
        };
    }

    const empBaseSalary = Number(employee.amount || (employee as any).basicSalary || 0);
    const calculatedBasic = roundValue(prorate(empBaseSalary, true));
    const baseAmount = empBaseSalary;

    if (!globalStructure) {
      return { baseAmount, basicSalary: calculatedBasic, grossSalary: calculatedBasic, netSalary: calculatedBasic, payableDays, earnings: [], deductions: [], epfDeduction: 0, esiDeduction: 0, employerEpf: 0, employerEsi: 0 };
    }
  
    let appliedEarningsSum = 0;
    const calculatedEarnings: EarningComponent[] = [];

    const resolveCeiling = (component: EarningComponent | DeductionComponent) => {
        const activeRule = (component.ceilingRules || []).find(rule =>
            (!rule.fromDate || payrollDate >= rule.fromDate) && (!rule.toDate || payrollDate <= rule.toDate)
        );
        return {
            cap: Number(activeRule?.ceilingCap ?? component.ceilingCap) || 0,
            rate: Number(activeRule?.percentage ?? component.value) || 0,
        };
    };

    (globalStructure.earnings || []).forEach((earning) => {
      const { cap, rate } = resolveCeiling(earning);
      const earningBase = cap > 0 ? Math.min(baseAmount, cap) : baseAmount;
      const earningAmount = earning.calculationType === 'Percentage' ? earningBase * (rate / 100) : rate;
      const proratedAmount = roundValue(prorate(earningAmount, earning.isAttendanceBased));
      if (!['employer epf', 'employer esi', 'basic salary'].includes(earning.name.toLowerCase())) {
        appliedEarningsSum += proratedAmount;
        calculatedEarnings.push({ ...earning, value: proratedAmount, calculationType: 'Fixed' });
      }
    });
  
    let employerEpf = 0;
    const employerEpfEarning = (globalStructure.earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
    if (employerEpfEarning) {
        const { cap, rate } = resolveCeiling(employerEpfEarning);
        const epfBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
        const epfAmount = calculatedBasic > 0 ? epfBase * ((rate || 12) / 100) : 0;
        employerEpf = roundValue(epfAmount);
        calculatedEarnings.push({ ...employerEpfEarning, name: 'Employer EPF', value: employerEpf, calculationType: 'Fixed' });
    }
  
    let employerEsi = 0;
    const employerEsiEarning = (globalStructure.earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
    if (employerEsiEarning) {
        const { cap, rate } = resolveCeiling(employerEsiEarning);
        const esiRate = (rate || 4) / 100;
        const esiAmount = cap > 0 && calculatedBasic > cap ? 0 : employerEsiEarning.calculationType === 'Percentage' ? (calculatedBasic * esiRate) : rate;
        employerEsi = roundValue(esiAmount);
        calculatedEarnings.push({ ...employerEsiEarning, name: 'Employer ESI', value: employerEsi, calculationType: 'Fixed' });
    }
  
    const totalEarnings = roundValue(calculatedBasic + appliedEarningsSum + employerEpf + employerEsi);
    const calculatedDeductions: DeductionComponent[] = [];
    let totalDeductionsValue = 0;
    let epfD = 0;

    (globalStructure.deductions || []).forEach((deduction) => {
      let deductionAmount = 0;
      const nameLower = deduction.name.toLowerCase();
      const { cap, rate } = resolveCeiling(deduction);
      if (nameLower === 'epf') {
            const epfBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
            deductionAmount = calculatedBasic > 0 ? roundValue(epfBase * ((rate || 24) / 100)) : 0;
            epfD = deductionAmount;
      }
      else if (nameLower === 'esi') {
          const esiBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
          deductionAmount = cap > 0 && calculatedBasic > cap ? 0 : roundValue(esiBase * ((rate || 0.75) / 100));
      }
      else {
        const deductionBase = cap > 0 ? Math.min(calculatedBasic, cap) : calculatedBasic;
        const val = deduction.calculationType === 'Percentage' ? deductionBase * (rate / 100) : rate;
        deductionAmount = roundValue(prorate(val, deduction.isAttendanceBased));
      }
      if (deductionAmount > 0) {
          calculatedDeductions.push({ ...deduction, value: deductionAmount, calculationType: 'Fixed' });
          totalDeductionsValue += deductionAmount;
      }
    });
  
    const netSalary = totalEarnings - totalDeductionsValue;
    return { 
        baseAmount, payableDays, basicSalary: calculatedBasic, grossSalary: totalEarnings, netSalary, 
        earnings: calculatedEarnings, deductions: calculatedDeductions, adminCharge: Math.round(epfD / 24),
        employerEpf, employerEsi, epfDeduction: epfD, od: od, hd: hd
    };
  };

