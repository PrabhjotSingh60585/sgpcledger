import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { resolvePortalId } from '@/lib/portal-registry';
import { SGPC_GATEWAY_COMMANDS, isCommandAuthorizedForPortal } from '@/lib/desktop-command-registry';
import { SEARCH_SOURCES } from '@/lib/search-record-registry';
import { isFeatureAuthorized } from '@/lib/permission-presets';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const actor = await getAdminRequestContext(request);
  if (!actor) return NextResponse.json({}, { status: 403, headers });
  const portal = resolvePortalId(actor.profile.role);
  const central = portal === 'auditor' || portal === 'secretary_education' || portal === 'assistant_director';
  const profile = actor.profile;
  const branchIds = [...new Set([profile.branchId, profile.branchCode,
    ...(portal === 'branch' ? [actor.uid, profile.uid] : [])].filter((v): v is string =>
      Boolean(v && !/^(all|central|all[_-]branches)$/i.test(v))))];
  const db = getAdminDb();
  if (!db) return NextResponse.json({}, { status: 503, headers });
  const settings = db.collection('system_settings');
  const [config, overrides, boundaries] = await db.getAll(...[
    'super_admin_config', 'user_permission_overrides', 'branch_permission_boundaries',
  ].map(id => settings.doc(id)));
  const role = portal === 'auditor' ? 'admin' : portal;
  const sources = SEARCH_SOURCES.filter(source => {
    const command = SGPC_GATEWAY_COMMANDS.find(item => item.code === source.code);
    if (!portal || portal === 'student' || portal === 'developer' || !command || !isCommandAuthorizedForPortal(command, portal)) return false;
    if (!central && !branchIds.length) return false;
    const keys = [source.slide, source.module, ...(source.slide === 'fee' ? ['feeManagement'] : []),
      ...(source.slide === 'budgets' ? ['budget'] : [])];
    if (keys.some(key => config.data()?.enabledFeatures?.[key] === false ||
        (role && config.data()?.rolePermissions?.[role]?.[key] === false))) return false;
    const overridesByUser = [actor.uid, profile.uid, profile.linkedEmployeeDocId, profile.employeeId]
      .flatMap(id => id ? [overrides.data()?.[id] ?? {}] : []);
    if (overridesByUser.some(policy => keys.some(key => policy[key] === false || policy[key + '__read'] === false) ||
        policy[source.module + '.' + source.sub + '__read'] === false)) return false;
    const policies = [profile.granularPermissions, ...[...branchIds, profile.email].flatMap(id =>
      id ? [boundaries.data()?.[id]] : [])];
    for (const policy of policies) {
      for (const key of keys) {
        if (policy?.[key] && policy[key][source.sub]?.read !== true) return false;
      }
    }
    if (portal === 'staff') return overridesByUser.some(policy => policy[source.slide] === true) ||
      isFeatureAuthorized(source.slide, profile.designation || 'staff', profile.assignedDuties);
    return true;
  }).map(source => source.source);
  return NextResponse.json({ uid: actor.uid, portal, central, branchIds, sources }, { headers });
}
