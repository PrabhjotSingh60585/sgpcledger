import type { Employee, SalaryStructure, ContractType, ContractIncrementRule } from '@/lib/types';
import { ALL_CONTRACT_TYPES } from '@/lib/types';

export interface IncrementEligibilityResult {
  isEligible: boolean;
  contractType: ContractType;
  rule?: ContractIncrementRule;
  allowedContractTypes: ContractType[];
  reason: string;
}

/**
 * Standard default eligible contract types when no custom structure rules are set
 */
export const DEFAULT_ELIGIBLE_INCREMENT_CONTRACT_TYPES: ContractType[] = ['Regular', 'Contract'];

/**
 * Evaluates whether an employee is eligible to receive increments based on their Contract Type
 * and the assigned Salary Structure policy.
 */
export function checkEmployeeIncrementEligibility(
  employee?: Partial<Employee> | null,
  structure?: SalaryStructure | null
): IncrementEligibilityResult {
  const contractType = (employee?.contractType || 'Regular') as ContractType;

  // 1. If structure has explicit contract increment policy enabled:
  if (structure?.enableContractTypeIncrements) {
    const allowed = structure.eligibleContractTypesForIncrement || DEFAULT_ELIGIBLE_INCREMENT_CONTRACT_TYPES;
    const rule = structure.contractTypeIncrementRules?.[contractType];
    const isAllowed = allowed.includes(contractType) && (rule ? rule.enabled : true);

    return {
      isEligible: isAllowed,
      contractType,
      rule: rule && rule.enabled ? rule : undefined,
      allowedContractTypes: allowed,
      reason: isAllowed
        ? `Eligible for increments under "${structure.name}" contract policy (${contractType}).`
        : `Salary structure "${structure.name}" restricts increments to [${allowed.join(', ')}].`,
    };
  }

  // 2. If structure has specific eligible contract types listed (even if toggle wasn't explicitly saved as boolean):
  if (structure?.eligibleContractTypesForIncrement && structure.eligibleContractTypesForIncrement.length > 0) {
    const allowed = structure.eligibleContractTypesForIncrement;
    const rule = structure.contractTypeIncrementRules?.[contractType];
    const isAllowed = allowed.includes(contractType) && (rule ? rule.enabled !== false : true);

    return {
      isEligible: isAllowed,
      contractType,
      rule: rule && rule.enabled ? rule : undefined,
      allowedContractTypes: allowed,
      reason: isAllowed
        ? `Eligible for increments under "${structure.name}" contract policy (${contractType}).`
        : `Salary structure "${structure.name}" restricts increments to [${allowed.join(', ')}].`,
    };
  }

  // 3. Default institutional policy when no custom structure restrictions exist:
  // Regular and Contract staff are eligible by default; temporary/adhoc types ('89 Days', 'Bill Mukta', 'Tender', 'Part-Time', 'Adhoc') require explicit approval.
  const defaultAllowed = DEFAULT_ELIGIBLE_INCREMENT_CONTRACT_TYPES;
  const isEligibleByDefault = defaultAllowed.includes(contractType);

  return {
    isEligible: isEligibleByDefault,
    contractType,
    allowedContractTypes: defaultAllowed,
    reason: isEligibleByDefault
      ? `Institutional default: ${contractType} staff are eligible for salary increments.`
      : `Institutional default: ${contractType} staff are not eligible for increments unless configured in Salary Structure.`,
  };
}
