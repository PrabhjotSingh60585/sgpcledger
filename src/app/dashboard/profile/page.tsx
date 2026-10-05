import { CompleteProfileClient } from './complete-profile-client';

export const metadata = {
  title: 'My Complete Profile | SGPC Institutional Ledger',
  description:
    'View and complete your official personnel profile, service particulars, salary structure, and credential dossier.',
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>;
}) {
  const resolvedSearchParams =
    searchParams && typeof (searchParams as Promise<Record<string, string | string[] | undefined>>).then === 'function'
      ? await searchParams
      : searchParams || {};

  const employeeId =
    typeof resolvedSearchParams.employeeId === 'string'
      ? resolvedSearchParams.employeeId
      : Array.isArray(resolvedSearchParams.employeeId)
        ? resolvedSearchParams.employeeId[0]
        : undefined;

  const staffId =
    typeof resolvedSearchParams.staffId === 'string'
      ? resolvedSearchParams.staffId
      : Array.isArray(resolvedSearchParams.staffId)
        ? resolvedSearchParams.staffId[0]
        : undefined;

  return <CompleteProfileClient preselectedEmployeeId={employeeId || staffId} />;
}
