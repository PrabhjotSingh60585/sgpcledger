/**
 * Infrastructure 5.0 — workspace catalogue and synthetic record generator.
 *
 * Source: "Infrastructure 5.0 | Professional UI addendum" (25 workspaces).
 * This module is presentation data only: it defines no schema, no API contract and
 * no permission model. Records are generated deterministically so the prototype is
 * stable between reloads and never touches institutional data.
 */

export type SyntheticColumnType =
  | 'code'
  | 'text'
  | 'status'
  | 'date'
  | 'amount'
  | 'number'
  | 'risk'
  | 'person';

export interface SyntheticColumn {
  key: string;
  label: string;
  type: SyntheticColumnType;
  /** Fields the prototype withholds from the inspector for role-scoped workspaces. */
  restricted?: boolean;
}

export interface InfrastructureWorkspace {
  id: string;
  title: string;
  strap: string;
  layout: string;
  workflow: string[];
  inspectorFields: string[];
  acceptance: string;
  columns: SyntheticColumn[];
}

const c = (
  key: string,
  label: string,
  type: SyntheticColumnType,
  restricted?: boolean,
): SyntheticColumn => ({ key, label, type, restricted });

export const INFRASTRUCTURE_WORKSPACES: InfrastructureWorkspace[] = [
  {
    id: 'command-centre',
    title: 'Command centre',
    strap: 'Overview, risks, utilisation and the capital pipeline',
    layout: 'KPI strip; condition matrix; prioritised exceptions; expenditure trend',
    workflow: ['Select institution or risk', 'Open filtered register', 'Pin saved view'],
    inspectorFields: ['Risk severity', 'Owner', 'Due date', 'Evidence age'],
    acceptance: 'No unverified metric appears as zero.',
    columns: [
      c('ref', 'Exception', 'code'),
      c('institution', 'Institution', 'text'),
      c('severity', 'Risk severity', 'risk'),
      c('owner', 'Owner', 'person'),
      c('due', 'Due date', 'date'),
      c('evidenceAge', 'Evidence age', 'number'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'campus-atlas',
    title: 'Campus atlas',
    strap: 'Spatial inventory and campus boundaries',
    layout: 'Map canvas; layer controls; property inspector; scale and north indicator',
    workflow: ['Select parcel or building', 'Draw draft boundary', 'Submit survey revision'],
    inspectorFields: ['Parcel ID', 'Survey date', 'Area', 'Coordinate system'],
    acceptance: 'Unverified geometry is labelled; restricted layers hidden.',
    columns: [
      c('parcel', 'Parcel ID', 'code'),
      c('campus', 'Campus', 'text'),
      c('area', 'Area (sq m)', 'number'),
      c('survey', 'Survey date', 'date'),
      c('datum', 'Coordinate system', 'text'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'property-dossier',
    title: 'Property dossier',
    strap: 'Land titles and legal records',
    layout: 'Parcel register; document preview; ownership timeline',
    workflow: ['Compare deed and survey', 'Flag discrepancy', 'Route for verification'],
    inspectorFields: ['Title type', 'Area', 'Lease expiry', 'Legal status'],
    acceptance: 'Area units convert without rounding source data.',
    columns: [
      c('khasra', 'Khasra', 'code'),
      c('title', 'Title type', 'text'),
      c('area', 'Area (kanal)', 'number'),
      c('lease', 'Lease expiry', 'date'),
      c('legal', 'Legal status', 'status'),
    ],
  },
  {
    id: 'building-explorer',
    title: 'Building explorer',
    strap: 'Buildings, floors and rooms',
    layout: 'Expandable location tree; floor canvas; room inspector',
    workflow: ['Select floor', 'Assign room use', 'Inspect building history'],
    inspectorFields: ['Building ID', 'Floor', 'Structural status', 'Usable area'],
    acceptance: 'Unsafe rooms excluded from available capacity.',
    columns: [
      c('building', 'Building ID', 'code'),
      c('floor', 'Floor', 'text'),
      c('structure', 'Structural status', 'risk'),
      c('usable', 'Usable area (sq m)', 'number'),
      c('rooms', 'Rooms', 'number'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'space-planner',
    title: 'Space planner',
    strap: 'Classroom and room allocation',
    layout: 'Room grid; timetable overlay; occupancy heatmap',
    workflow: ['Drag proposed allocation', 'Validate clash', 'Publish approved schedule'],
    inspectorFields: ['Room capacity', 'Section', 'Time', 'Accessibility'],
    acceptance: 'Conflicting allocations blocked.',
    columns: [
      c('room', 'Room', 'code'),
      c('section', 'Section', 'text'),
      c('capacity', 'Capacity', 'number'),
      c('slot', 'Time', 'text'),
      c('access', 'Accessibility', 'text'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'academic-facilities',
    title: 'Academic facilities',
    strap: 'Laboratories, libraries, sports and workshops',
    layout: 'Facility register; equipment linkage; readiness checklist',
    workflow: ['Select facility', 'Link inventory', 'Create deficiency request'],
    inspectorFields: ['Facility type', 'Capacity', 'Equipment', 'Readiness'],
    acceptance: 'Inventory quantities are referenced not duplicated.',
    columns: [
      c('facility', 'Facility', 'text'),
      c('type', 'Facility type', 'text'),
      c('capacity', 'Capacity', 'number'),
      c('equipment', 'Equipment', 'text'),
      c('readiness', 'Readiness', 'status'),
    ],
  },
  {
    id: 'residential-dining',
    title: 'Residential and dining',
    strap: 'Hostels, kitchens and dining',
    layout: 'Bed allocation matrix; hygiene checklist; service calendar',
    workflow: ['Assign bed', 'Inspect kitchen', 'Report unavailable facility'],
    inspectorFields: ['Bed status', 'Occupancy', 'Hygiene evidence', 'Inspection date'],
    acceptance: 'Sensitive resident details restricted.',
    columns: [
      c('block', 'Block', 'code'),
      c('beds', 'Beds', 'number'),
      c('occupancy', 'Occupancy', 'number'),
      c('hygiene', 'Hygiene evidence', 'status'),
      c('inspection', 'Inspection date', 'date'),
      c('resident', 'Resident', 'person', true),
    ],
  },
  {
    id: 'utilities-control-room',
    title: 'Utilities control room',
    strap: 'Water, electricity, solar and HVAC',
    layout: 'Meter trends; consumption table; anomaly queue',
    workflow: ['Enter reading or import', 'Validate rollover', 'Compare bill'],
    inspectorFields: ['Meter ID', 'Unit', 'Reading', 'Timestamp', 'Source'],
    acceptance: 'Missing readings never treated as zero consumption.',
    columns: [
      c('meter', 'Meter ID', 'code'),
      c('unit', 'Unit', 'text'),
      c('reading', 'Reading', 'number'),
      c('timestamp', 'Timestamp', 'date'),
      c('source', 'Source', 'text'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'digital-infrastructure',
    title: 'Digital infrastructure',
    strap: 'IT, network and hardware',
    layout: 'Device topology; device register; connectivity inspector',
    workflow: ['Open integration diagnostics', 'Link asset', 'Schedule service'],
    inspectorFields: ['Asset ID', 'Device type', 'Last seen', 'Firmware'],
    acceptance: 'Credentials never displayed in register.',
    columns: [
      c('asset', 'Asset ID', 'code'),
      c('device', 'Device type', 'text'),
      c('seen', 'Last seen', 'date'),
      c('firmware', 'Firmware', 'text'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'safety-accessibility',
    title: 'Safety and accessibility',
    strap: 'Fire, structural and inclusive access',
    layout: 'Risk matrix; evacuation plan viewer; inspection queue',
    workflow: ['Flag critical hazard', 'Restrict use', 'Assign corrective action'],
    inspectorFields: ['Hazard', 'Location', 'Severity', 'Evidence', 'Closure authority'],
    acceptance: 'Critical hazard cannot be hidden by aggregate score.',
    columns: [
      c('hazard', 'Hazard', 'text'),
      c('location', 'Location', 'text'),
      c('severity', 'Severity', 'risk'),
      c('evidence', 'Evidence', 'status'),
      c('authority', 'Closure authority', 'person'),
    ],
  },
  {
    id: 'asset-lifecycle',
    title: 'Asset lifecycle',
    strap: 'Physical assets and condition',
    layout: 'Asset register; lifecycle timeline; QR label preview',
    workflow: ['Scan or search asset', 'Inspect', 'Transfer through inventory'],
    inspectorFields: ['Asset reference', 'Condition', 'Warranty', 'Location'],
    acceptance: 'Transfer respects inventory source of truth.',
    columns: [
      c('asset', 'Asset reference', 'code'),
      c('condition', 'Condition', 'risk'),
      c('warranty', 'Warranty expiry', 'date'),
      c('location', 'Location', 'text'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'maintenance-dispatch',
    title: 'Maintenance dispatch',
    strap: 'Service requests and work orders',
    layout: 'Kanban by status; dispatch calendar; ticket inspector',
    workflow: ['Triage', 'Assign technician', 'Estimate', 'Approve', 'Verify closure'],
    inspectorFields: ['Priority', 'SLA', 'Assignee', 'Estimate', 'Evidence'],
    acceptance: 'Completion requires authorised evidence.',
    columns: [
      c('ticket', 'Ticket', 'code'),
      c('priority', 'Priority', 'risk'),
      c('sla', 'SLA (hours)', 'number'),
      c('assignee', 'Assignee', 'person'),
      c('estimate', 'Estimate', 'amount'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'preventive-maintenance',
    title: 'Preventive maintenance',
    strap: 'Recurring services and warranties',
    layout: 'Calendar; service schedule grid; overdue queue',
    workflow: ['Generate work order', 'Reschedule with reason', 'Record service'],
    inspectorFields: ['Interval', 'Next due', 'Vendor', 'Warranty', 'Service history'],
    acceptance: 'Recurring generation is idempotent.',
    columns: [
      c('schedule', 'Schedule', 'code'),
      c('interval', 'Interval (days)', 'number'),
      c('nextDue', 'Next due', 'date'),
      c('vendor', 'Vendor', 'text'),
      c('warranty', 'Warranty', 'status'),
    ],
  },
  {
    id: 'engineering-studio',
    title: 'Engineering studio',
    strap: 'Estimates, BOQ and drawings',
    layout: 'Drawing viewer; quantity spreadsheet; cost summary',
    workflow: ['Create estimate revision', 'Enter quantities', 'Compare rates'],
    inspectorFields: ['Item', 'Unit', 'Quantity', 'Rate', 'Tax', 'Revision'],
    acceptance: 'Approved estimate immutable; totals reconcile.',
    columns: [
      c('item', 'Item', 'text'),
      c('unit', 'Unit', 'text'),
      c('quantity', 'Quantity', 'number'),
      c('rate', 'Rate', 'amount'),
      c('revision', 'Revision', 'code'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'tender-desk',
    title: 'Tender desk',
    strap: 'Contractor selection and work orders',
    layout: 'Tender timeline; bid comparison matrix; document viewer',
    workflow: ['Record bids', 'Compare scope', 'Route sanction', 'Issue contract'],
    inspectorFields: ['Vendor', 'Bid', 'Validity', 'Eligibility', 'Decision evidence'],
    acceptance: 'Unauthorised users cannot view sealed bids.',
    columns: [
      c('tender', 'Tender', 'code'),
      c('vendor', 'Vendor', 'text'),
      c('bid', 'Bid', 'amount', true),
      c('validity', 'Validity', 'date'),
      c('eligibility', 'Eligibility', 'status'),
    ],
  },
  {
    id: 'project-control',
    title: 'Project control',
    strap: 'Construction and development',
    layout: 'Gantt timeline; milestone grid; budget versus actual',
    workflow: ['Update progress', 'Raise change order', 'Review dependencies'],
    inspectorFields: ['Baseline date', 'Actual date', 'Cost', 'Progress', 'Dependency'],
    acceptance: 'Baseline changes require approval.',
    columns: [
      c('project', 'Project', 'code'),
      c('baseline', 'Baseline date', 'date'),
      c('actual', 'Forecast date', 'date'),
      c('cost', 'Cost', 'amount'),
      c('progress', 'Progress %', 'number'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'measurement-billing',
    title: 'Measurement and billing',
    strap: 'Measurement book and running bills',
    layout: 'Measurement spreadsheet; drawing reference; bill reconciliation',
    workflow: ['Enter measured quantities', 'Certify', 'Calculate cumulative bill'],
    inspectorFields: ['BOQ item', 'Previous quantity', 'Current quantity', 'Certified rate'],
    acceptance: 'Overbilling and duplicate certification blocked.',
    columns: [
      c('boq', 'BOQ item', 'code'),
      c('previous', 'Previous qty', 'number'),
      c('current', 'Current qty', 'number'),
      c('rate', 'Certified rate', 'amount'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'capital-handover',
    title: 'Capital handover',
    strap: 'Completion, warranties and capitalisation',
    layout: 'Handover checklist; defect list; asset and voucher links',
    workflow: ['Verify completion', 'Record defects', 'Submit accounting recognition'],
    inspectorFields: ['Completion evidence', 'Asset reference', 'Recognition date'],
    acceptance: 'No automatic expense from project sanction.',
    columns: [
      c('asset', 'Asset reference', 'code'),
      c('completion', 'Completion evidence', 'status'),
      c('recognition', 'Recognition date', 'date'),
      c('value', 'Capitalised value', 'amount'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'compliance-desk',
    title: 'Compliance desk',
    strap: 'Certificates and statutory obligations',
    layout: 'Expiry calendar; obligation matrix; evidence preview',
    workflow: ['Select applicable rule', 'Upload certificate', 'Verify renewal'],
    inspectorFields: ['Authority', 'Rule version', 'Validity', 'Verification status'],
    acceptance: 'Unknown applicability explicitly flagged.',
    columns: [
      c('obligation', 'Obligation', 'text'),
      c('authority', 'Authority', 'text'),
      c('rule', 'Rule version', 'code'),
      c('validity', 'Validity', 'date'),
      c('verification', 'Verification', 'status'),
    ],
  },
  {
    id: 'inspection-studio',
    title: 'Inspection studio',
    strap: 'Digital surveys and audits',
    layout: 'Checklist editor; evidence gallery; findings register',
    workflow: ['Complete offline draft', 'Attach evidence', 'Sync', 'Sign review'],
    inspectorFields: ['Template version', 'Answer', 'Evidence', 'Inspector', 'Finding'],
    acceptance: 'Conflicts require review before final submission.',
    columns: [
      c('template', 'Template version', 'code'),
      c('inspector', 'Inspector', 'person'),
      c('finding', 'Finding', 'text'),
      c('evidence', 'Evidence', 'status'),
      c('date', 'Inspected', 'date'),
    ],
  },
  {
    id: 'development-planner',
    title: 'Development planner',
    strap: 'Gap analysis and multi-year investment',
    layout: 'Scenario table; demand chart; priority matrix',
    workflow: ['Set enrolment forecast', 'Compare scenarios', 'Submit plan'],
    inspectorFields: ['Assumption', 'Target', 'Shortage', 'Cost', 'Funding source'],
    acceptance: 'Forecasts distinguished from approved budgets.',
    columns: [
      c('scenario', 'Scenario', 'text'),
      c('target', 'Target', 'number'),
      c('shortage', 'Shortage', 'number'),
      c('cost', 'Cost', 'amount'),
      c('funding', 'Funding source', 'text'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'central-command',
    title: 'Central command',
    strap: 'Cross-institution oversight',
    layout: 'Institution matrix; regional filters; exception queue',
    workflow: ['Drill into authorised institution', 'Compare', 'Request correction'],
    inspectorFields: ['Institution', 'Score', 'Data freshness', 'Risk', 'Funding gap'],
    acceptance: 'Department scope enforced on server.',
    columns: [
      c('institution', 'Institution', 'text'),
      c('score', 'Score', 'number'),
      c('freshness', 'Data freshness', 'date'),
      c('risk', 'Risk', 'risk'),
      c('gap', 'Funding gap', 'amount'),
    ],
  },
  {
    id: 'document-studio',
    title: 'Document studio',
    strap: 'Drawings, certificates and evidence',
    layout: 'Document tree; PDF canvas; metadata inspector',
    workflow: ['Upload revision', 'Compare', 'Redact export', 'Link evidence'],
    inspectorFields: ['Document type', 'Version', 'Checksum', 'Access scope'],
    acceptance: 'Restricted documents never exposed by search.',
    columns: [
      c('document', 'Document', 'text'),
      c('type', 'Document type', 'text'),
      c('version', 'Version', 'code'),
      c('checksum', 'Checksum', 'code'),
      c('scope', 'Access scope', 'text'),
    ],
  },
  {
    id: 'report-designer',
    title: 'Report designer',
    strap: 'Registers, reports and exports',
    layout: 'Report preview; field selector; page settings',
    workflow: ['Select template', 'Filter', 'Preview', 'Export PDF or Excel'],
    inspectorFields: ['Template', 'Period', 'Filters', 'Source timestamp'],
    acceptance: 'Export matches filtered authorised data.',
    columns: [
      c('template', 'Template', 'text'),
      c('period', 'Period', 'text'),
      c('source', 'Source', 'text'),
      c('timestamp', 'Source timestamp', 'date'),
      c('status', 'Status', 'status'),
    ],
  },
  {
    id: 'integration-diagnostics',
    title: 'Integration and diagnostics',
    strap: 'Hardware, sync and application health',
    layout: 'Connection register; event log; retry queue',
    workflow: ['Test adapter', 'Inspect error', 'Retry safe job'],
    inspectorFields: ['Connector', 'Status', 'Last sync', 'Error code', 'Correlation ID'],
    acceptance: 'No secrets in logs; duplicate jobs prevented.',
    columns: [
      c('connector', 'Connector', 'text'),
      c('lastSync', 'Last sync', 'date'),
      c('errorCode', 'Error code', 'code'),
      c('correlation', 'Correlation ID', 'code'),
      c('status', 'Status', 'status'),
    ],
  },
];

export const RECORD_STATES = [
  'Draft',
  'Pending verification',
  'Verified',
  'Needs evidence',
  'Closed',
] as const;

export type RecordState = (typeof RECORD_STATES)[number];

export interface SyntheticRecord {
  id: string;
  status: string;
  lastVerified: string;
  [key: string]: string | number;
}

const TEXT_POOL = [
  'Central Block',
  'North Wing Annexe',
  'Boys Hostel A',
  'Kirtan Hall',
  'Science Block',
  'Library Annexe',
  'Staff Quarters',
  'Sports Pavilion',
  'Langar Hall',
  'Water Works',
];

const PERSON_POOL = [
  'S. Kaur',
  'H. Singh',
  'R. Kaur',
  'A. Singh',
  'G. Singh',
  'M. Kaur',
  'J. Singh',
  'P. Kaur',
];

const RISK_POOL = ['Low', 'Moderate', 'High', 'Critical'];

/** Small deterministic LCG so the prototype renders the same rows on every load. */
function createRandom(seed: number) {
  let state = (seed * 2654435761) % 4294967296;
  if (state <= 0) state += 4294967295;
  return {
    next: () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    },
  };
}

function isoDate(base: Date, offsetDays: number): string {
  const d = new Date(base.getTime() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

/**
 * Deterministic synthetic rows for one workspace. `variant` changes the seed so the
 * "Refresh sample rows" command produces a different but stable set.
 */
export function buildSyntheticRecords(
  workspace: InfrastructureWorkspace,
  variant = 0,
  count = 36,
): SyntheticRecord[] {
  const index = INFRASTRUCTURE_WORKSPACES.findIndex((w) => w.id === workspace.id);
  const rand = createRandom(index + 3 + variant * 17);
  const base = new Date('2026-10-01T00:00:00Z');
  const prefix = workspace.id
    .split('-')
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 3);

  const rows: SyntheticRecord[] = [];
  for (let i = 0; i < count; i += 1) {
    const status = RECORD_STATES[Math.floor(rand.next() * RECORD_STATES.length)];
    const lastVerified = isoDate(base, -Math.floor(rand.next() * 150));
    const row: SyntheticRecord = {
      id: `${workspace.id}-${String(i + 1).padStart(3, '0')}`,
      status,
      lastVerified,
    };

    for (const column of workspace.columns) {
      const serial = String(i + 1).padStart(3, '0');
      switch (column.type) {
        case 'code':
          row[column.key] = `${prefix}-${serial}`;
          break;
        case 'status':
          row[column.key] = status;
          break;
        case 'risk':
          row[column.key] = RISK_POOL[Math.floor(rand.next() * RISK_POOL.length)];
          break;
        case 'person':
          row[column.key] = PERSON_POOL[Math.floor(rand.next() * PERSON_POOL.length)];
          break;
        case 'date':
          row[column.key] = isoDate(base, Math.floor(rand.next() * 240) - 60);
          break;
        case 'amount':
          row[column.key] = Math.round((25000 + rand.next() * 9_500_000) / 100) * 100;
          break;
        case 'number':
          row[column.key] = 1 + Math.floor(rand.next() * 480);
          break;
        case 'text':
        default:
          row[column.key] = TEXT_POOL[(i + Math.floor(rand.next() * TEXT_POOL.length)) % TEXT_POOL.length];
          break;
      }
    }
    rows.push(row);
  }
  return rows;
}

export function formatColumnValue(column: SyntheticColumn, value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  switch (column.type) {
    case 'amount':
      return `₹${Number(value).toLocaleString('en-IN')}`;
    case 'number':
      return Number(value).toLocaleString('en-IN');
    case 'date': {
      const raw = String(value);
      const parsed = new Date(`${raw}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return raw;
      return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    default:
      return String(value);
  }
}

/** A record is stale when its evidence has not been verified in the last 90 days. */
export function isStale(record: SyntheticRecord, reference = new Date('2026-12-04T00:00:00Z')): boolean {
  const verified = new Date(`${record.lastVerified}T00:00:00Z`);
  if (Number.isNaN(verified.getTime())) return false;
  return reference.getTime() - verified.getTime() > 90 * 86400000;
}
