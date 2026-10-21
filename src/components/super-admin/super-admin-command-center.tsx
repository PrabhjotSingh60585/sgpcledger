'use client';

import React, { useState, useMemo } from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { useToast } from '@/hooks/use-toast';
import {
  ShieldAlert,
  ShieldCheck,
  Zap,
  Activity,
  Server,
  Layers,
  Building2,
  Lock,
  Unlock,
  Radio,
  FileSpreadsheet,
  RefreshCw,
  Sparkles,
  Database,
  Cpu,
  Bell,
  Mail,
  Users,
  Wallet,
  HandCoins,
  FileCheck2,
  Clock,
  Terminal,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

// Subcomponents
import { ActivityLogStream } from '@/components/super-admin/activity-log-stream';
import { FirebaseDatabaseManager } from '@/components/super-admin/firebase-database-manager';
import { GlobalBroadcastManager } from '@/components/super-admin/global-broadcast-manager';

export function SuperAdminCommandCenter() {
  const db = useFirestore();
  const { toast } = useToast();
  const {
    currentUser,
    currentUserProfile,
    allUsers,
    safeUsers,
    isSuperAdmin,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
  } = useData();

  const [activeTab, setActiveTab] = useState('overview');

  // Calculate live organization-wide aggregated metrics
  const branchNodes = useMemo(() => allUsers.filter((u) => u.role === 'branch'), [allUsers]);
  const activeBranchNodes = useMemo(() => branchNodes.filter((b) => b.status !== 'suspended'), [branchNodes]);

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-700 pb-16">
      {/* Supreme Executive Command Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-zinc-950 border border-slate-800 shadow-2xl p-6 md:p-8">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-widest px-2.5 py-0.5 border-none shadow-lg shadow-amber-500/20">
                <Cpu className="h-3 w-3 mr-1" />
                Root Architectural Control Plane
              </Badge>
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-800 text-[10px] font-bold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                <span>REAL-TIME STREAM ONLINE</span>
              </div>
              <Badge variant="outline" className="text-[10px] font-mono border-slate-700 text-slate-400">
                HOST: US-CENTRAL1 // LATENCY &lt; 38MS
              </Badge>
            </div>

            <h1 className="text-2xl md:text-4xl font-black tracking-tight text-white uppercase flex items-center gap-3">
              <span>Super Admin Command Center</span>
              <Sparkles className="h-6 w-6 text-amber-400 shrink-0" />
            </h1>

            <p className="text-xs md:text-sm text-slate-400 max-w-3xl leading-relaxed">
              System-level diagnostics and read-only institutional oversight. Operational approvals and branch/staff permissions are managed by the Institutional Admin.
            </p>
          </div>

        </div>

        {/* Global Key Performance Telemetry HUD */}
        <div className="mt-8 grid grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-850 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Branch Network</span>
              <Building2 className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-xl md:text-2xl font-black text-amber-400 mt-1">
              {activeBranchNodes.length} / {branchNodes.length}
            </div>
            <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
              <span>Active Branch Nodes</span>
              <span className="text-amber-500 font-bold">
                {branchNodes.length - activeBranchNodes.length} Frozen
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-850 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Users & Staff</span>
              <Users className="h-4 w-4 text-purple-400" />
            </div>
            <div className="text-xl md:text-2xl font-black text-purple-400 mt-1">{allUsers.length}</div>
            <div className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
              <span>Across All Institutions</span>
              <span className="text-purple-500 font-bold">Unified Directory</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Tabbed Command Deck */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="border-b border-slate-800 pb-2">
          <TabsList className="bg-slate-950/80 p-1.5 rounded-2xl border border-slate-800 flex flex-wrap gap-1 h-auto">
            <TabsTrigger
              value="overview"
              className="rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-slate-400 hover:text-white transition-all"
            >
              <Activity className="h-3.5 w-3.5 mr-2" />
              Executive Pulse
            </TabsTrigger>

            <TabsTrigger
              value="stream"
              className="rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-slate-400 hover:text-white transition-all"
            >
              <Terminal className="h-3.5 w-3.5 mr-2" />
              Live Activity Trail
            </TabsTrigger>

            <TabsTrigger
              value="database"
              className="rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-slate-400 hover:text-white transition-all"
            >
              <Database className="h-3.5 w-3.5 mr-2" />
              Database Console
            </TabsTrigger>

            <TabsTrigger
              value="broadcast"
              className="rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-slate-400 hover:text-white transition-all"
            >
              <Radio className="h-3.5 w-3.5 mr-2" />
              Global Broadcast
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: Executive Pulse */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Col: Executive Actions & Shortcuts */}
            <div className="lg:col-span-8 space-y-6">
              <Card className="bg-slate-900/50 border-slate-800 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    Supreme Administrative Authority Matrix
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-400">
                    Direct access to core system switches and cross-branch operations.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div
                    onClick={() => setActiveTab('stream')}
                    className="p-4 rounded-2xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 cursor-pointer transition-all hover:border-purple-500/50 group"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Terminal className="h-5 w-5 text-purple-400 group-hover:scale-110 transition-transform" />
                      <Badge variant="outline" className="text-[9px] uppercase border-slate-700 text-slate-300">
                        ONE SLIDE
                      </Badge>
                    </div>
                    <h4 className="text-sm font-black text-white">Unified Activity Trail</h4>
                    <p className="text-xs text-slate-400 mt-1">
                      Full-spectrum real-time audit log with deep JSON payload inspection and instant CSV export.
                    </p>
                  </div>

                  <div
                    onClick={() => setActiveTab('database')}
                    className="p-4 rounded-2xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 cursor-pointer transition-all hover:border-emerald-500/50 group"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Database className="h-5 w-5 text-emerald-400 group-hover:scale-110 transition-transform" />
                      <Badge variant="outline" className="text-[9px] uppercase border-slate-700 text-slate-300">
                        ROOT POWERS
                      </Badge>
                    </div>
                    <h4 className="text-sm font-black text-white">Firestore Database Console</h4>
                    <p className="text-xs text-slate-400 mt-1">
                      Inspect, query, and edit raw documents across 15 collections, run schema repairs, or download full backups.
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Branch Network Snapshot */}
              <Card className="bg-slate-900/50 border-slate-800 text-slate-100">
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div>
                    <CardTitle className="text-base font-black uppercase tracking-wider">Branch Nodes Snapshot</CardTitle>
                    <CardDescription className="text-xs text-slate-400">
                      Live status of all registered institutional operating units.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="divide-y divide-slate-800">
                    {branchNodes.slice(0, 5).map((branch) => (
                      <div key={branch.uid} className="py-3 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-2 rounded-xl bg-slate-800 text-slate-300">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <h5 className="text-xs font-bold text-white truncate">
                              {branch.displayName || branch.branchName || 'Branch'}
                            </h5>
                            <p className="text-[11px] text-slate-400 truncate">{branch.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={`text-[9px] uppercase font-black ${
                              branch.status === 'suspended'
                                ? 'bg-red-950 text-red-400 border-red-800'
                                : 'bg-emerald-950 text-emerald-400 border-emerald-800'
                            }`}
                          >
                            {branch.status === 'suspended' ? 'FROZEN' : 'ACTIVE'}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedUserIdForAdmin(branch.uid);
                              toast({
                                title: 'Branch Scope Active',
                                description: `Filtering records to ${branch.displayName || 'branch'}.`,
                              });
                            }}
                            className="h-7 text-[10px] font-bold text-cyan-400 hover:text-cyan-300"
                          >
                            Audit
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Col: Telemetry, Active Kill Switches & System Specs */}
            <div className="lg:col-span-4 space-y-6">
              <Card className="bg-slate-900/50 border-slate-800 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                    <Server className="h-4 w-4 text-cyan-400" />
                    Cloud Architecture Pulse
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                      <span className="text-slate-400">Database Engine</span>
                      <span className="font-bold text-white font-mono">Google Cloud Firestore</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                      <span className="text-slate-400">Authentication</span>
                      <span className="font-bold text-emerald-400 font-mono">Firebase Identity + TOTP</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                      <span className="text-slate-400">Universal SMTP Gateway</span>
                      <span className="font-bold text-amber-400 font-mono">smtp.gmail.com:587</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                      <span className="text-slate-400">Active Super Admin</span>
                      <span className="font-bold text-cyan-400 font-mono truncate max-w-[150px]">
                        {currentUser?.email}
                      </span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                      <span className="text-slate-400">Security Architecture</span>
                      <span className="font-bold text-purple-400 font-mono">Dual-Layer 2FA Enforced</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-slate-900/50 border-slate-800 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base font-black uppercase tracking-wider flex items-center gap-2">
                    <Radio className="h-4 w-4 text-amber-400" />
                    Urgent Actions
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Button
                    onClick={() => setActiveTab('broadcast')}
                    className="w-full justify-start bg-slate-950 hover:bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200"
                  >
                    <Radio className="h-4 w-4 mr-2 text-amber-400" />
                    Dispatch Emergency Staff Broadcast
                  </Button>

                  <Button
                    onClick={() => setActiveTab('database')}
                    className="w-full justify-start bg-slate-950 hover:bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200"
                  >
                    <Database className="h-4 w-4 mr-2 text-cyan-400" />
                    Run Schema Auto-Repair Diagnosis
                  </Button>

                  <Button
                    onClick={() => setActiveTab('workflow')}
                    className="w-full justify-start bg-slate-950 hover:bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200"
                  >
                    <Sliders className="h-4 w-4 mr-2 text-primary" />
                    Update Approval Limit Multipliers
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* Tab 4: Live Activity Trail ("One Slide") */}
        <TabsContent value="stream" className="space-y-6">
          <ActivityLogStream />
        </TabsContent>

        {/* Tab 5: Firebase Database Console */}
        <TabsContent value="database" className="space-y-6">
          <FirebaseDatabaseManager />
        </TabsContent>

        {/* Tab 6: Global Broadcast */}
        <TabsContent value="broadcast" className="space-y-6">
          <GlobalBroadcastManager />
        </TabsContent>
      </Tabs>
    </div>
  );
}
