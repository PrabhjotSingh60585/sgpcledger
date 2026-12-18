'use client';

import { getAdminSlide } from '@/lib/admin-slides';
import { useMemo } from 'react';
import { useData } from '@/context/data-context';
import { CENTRAL_SLIDE_REGISTRY } from '@/lib/central-permission-registry';
import { SGPC_GATEWAY_COMMANDS, isCommandAuthorizedForPortal, isDesktopCommandVisible } from '@/lib/desktop-command-registry';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { isDashboardSlideHidden, slideForDashboardRoute } from '@/lib/dashboard-route-access';
import { resolvePortalId } from '@/lib/portal-registry';
import { hasPermission } from '@/lib/permission-presets';
import { GRANULAR_SYSTEM_MODULES } from '@/lib/granular-permissions';

export function useAuthorizedDesktopCommands() {
  const { currentUser, currentUserProfile, currentUserRole, userPermissionOverrides, branchPermissionBoundaries,
    isProfileLoading, isSuperAdmin, isExecutive, permissionSettingsStatus, enabledFeatures, rolePermissions,
    keyboardShortcuts, currentBranchId } = useData();
  return useMemo(() => {
    const profile = currentUserProfile;
    const portal = resolvePortalId(currentUserRole, profile?.role);
    if (!portal || !currentUser || !profile || (profile.uid !== currentUser.uid && profile.id !== currentUser.uid) ||
        profile.status === 'deleted' || profile.status === 'suspended' || isProfileLoading || permissionSettingsStatus !== 'ready') return [];
    const context = { currentUser, currentUserProfile, currentUserRole, userPermissionOverrides, branchPermissionBoundaries,
      isProfileLoading, isSuperAdmin, isExecutive };
    const disabledRoutes = new Set(keyboardShortcuts.filter(s => s.disabled).map(s => s.path));
    const userKeys = [currentUser.uid, profile.linkedEmployeeDocId, profile.employeeId];
    const branchKeys = [currentBranchId, profile.branchId, profile.branchCode, portal === 'branch' && currentUser.uid];
    const desktop = isElectronDesktopRuntime();
    return SGPC_GATEWAY_COMMANDS.filter(command => {
      if (!isCommandAuthorizedForPortal(command, portal) || (desktop ? !isDesktopCommandVisible(command.path) : command.code === 'PL')) return false;
      const [path, query] = command.path.split('?');
      if (portal === 'student' && !['/dashboard/student', '/desktop-launcher'].includes(path)) return false;
      if (portal === 'developer' && !['/dashboard/super-admin','/dashboard/help','/dashboard/surveys','/desktop-launcher','/dashboard'].includes(path)) return false;
      if (portal === 'branch' && ['/dashboard/workflows','/dashboard/schools-directory'].includes(path)) return false;
      if (portal === 'auditor' && ['/dashboard/timetable','/dashboard/academic-planner','/dashboard/student-ranking','/dashboard/academics'].includes(path)) return false;
      const params = new URLSearchParams(query);
      if (path === '/dashboard/salary' && params.get('tab') === 'review' && portal === 'branch' && !hasPermission('canManageSalaryApprovals', currentUserRole, profile.assignedDuties)) return false;
      const slide = slideForDashboardRoute(path, params);
      if (isDashboardSlideHidden(slide, context)) return false;
      if (disabledRoutes.has(command.path) || disabledRoutes.has(path)) return false;
      if (!slide) return true;
      const roleFlags = portal === 'branch' ? rolePermissions.branch : portal === 'auditor' ? rolePermissions.admin : undefined;
      if (enabledFeatures[slide] === false || roleFlags?.[slide] === false) return false;
      const feature = CENTRAL_SLIDE_REGISTRY.find(s => s.primaryRoute === path)?.features.find(f => f.route === command.path);
      const granularModule = GRANULAR_SYSTEM_MODULES.find(m => m.featureId === slide);
      const sub = feature?.id ?? params.get('tab');
      const denyKeys = [slide, slide + '__read'];
      if (granularModule && sub) denyKeys.push(granularModule.id + '.' + sub + '__read');
      if (userKeys.some(k => k && denyKeys.some(key => userPermissionOverrides[k]?.[key] === false))) return false;
      if (!granularModule) return true;
      const boundaries = branchKeys.flatMap(k => k && branchPermissionBoundaries[k] ? [branchPermissionBoundaries[k]] : []);
      const permissions = [profile.granularPermissions, ...boundaries];
      return permissions.every(map => {
        const entries = map?.[granularModule.id] ?? map?.[slide];
        if (!entries) return true;
        if (sub && entries[sub]) return entries[sub].read === true;
        return Object.values(entries).some(capability => capability.read);
      });
    }).map(command => {
      if (portal !== 'auditor') return command;
      const [path, query] = command.path.split('?');
      const slide = getAdminSlide(path, new URLSearchParams(query).get('tab'));
      if (!slide || slide.href !== command.path) return command;
      return { ...command, label: slide.titleEn, punjabiLabel: slide.titlePa, keywords: [...(command.keywords || []), command.label] };
    });
  }, [currentUser, currentUserProfile, currentUserRole, userPermissionOverrides, branchPermissionBoundaries,
    isProfileLoading, isSuperAdmin, isExecutive, permissionSettingsStatus, enabledFeatures, rolePermissions,
    keyboardShortcuts, currentBranchId]);
}
