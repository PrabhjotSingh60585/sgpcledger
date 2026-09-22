'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useData } from '@/context/data-context';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { firestore as db } from '@/firebase/firebase';
import { Fingerprint, CheckCircle2, XCircle } from 'lucide-react';
import type { AttendanceLog } from '@/lib/types';

export default function BiometricLogsPage() {
    const { currentBranchId, currentUserRole, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin, isSuperAdmin } = useData();
    const isAdmin = currentUserRole === 'admin' || isSuperAdmin;
    const [logs, setLogs] = React.useState<AttendanceLog[]>([]);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        if (!currentBranchId) return;

        const q = query(
            collection(db, 'attendance_logs'),
            where('branchId', '==', currentBranchId),
            orderBy('punchTime', 'desc'),
            limit(100)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const fetchedLogs: AttendanceLog[] = [];
            snapshot.forEach((doc) => {
                fetchedLogs.push(doc.data() as AttendanceLog);
            });
            setLogs(fetchedLogs);
            setLoading(false);
        }, (error) => {
            console.error("Error fetching attendance logs:", error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [currentBranchId]);

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight md:text-4xl flex items-center gap-3">
                        <Fingerprint className="w-8 h-8 text-primary" />
                        Live Biometric Logs
                    </h1>
                    <p className="text-muted-foreground">
                        Real-time attendance punches received from biometric devices.
                    </p>
                </div>
                {isAdmin && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 mt-4 sm:mt-0">
                        <span className="text-sm font-semibold text-muted-foreground">Select Branch:</span>
                        <select
                            className="p-2 border rounded-md bg-background text-sm"
                            value={selectedUserIdForAdmin || 'all-users'}
                            onChange={(e) => setSelectedUserIdForAdmin(e.target.value === 'all-users' ? null : e.target.value)}
                        >
                            <option value="all-users">Please Select a Branch...</option>
                            {safeNonAdminUsers.map(user => (
                                <option key={user.uid} value={user.uid}>
                                    {user.displayName || user.email}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {!currentBranchId ? (
                <div className="p-8 text-center bg-muted/50 rounded-xl border border-dashed">
                    <p className="text-muted-foreground font-medium">Please select a specific branch above to view its live logs.</p>
                </div>
            ) : (
                <Card className="border shadow-sm">
                    <CardHeader>
                        <CardTitle>Recent Punches (Last 100)</CardTitle>
                        <CardDescription>
                            This table automatically updates as employees punch in/out.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="rounded-md border">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Time</TableHead>
                                        <TableHead>Biometric ID</TableHead>
                                        <TableHead>Employee ID</TableHead>
                                        <TableHead>Device</TableHead>
                                        <TableHead>Punch Mode</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {loading ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center py-8">Loading logs...</TableCell>
                                        </TableRow>
                                    ) : logs.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                                No recent attendance logs found for this branch.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        logs.map((log) => (
                                            <TableRow key={log.id}>
                                                <TableCell className="font-medium whitespace-nowrap">
                                                    {new Date(log.punchTime).toLocaleString()}
                                                </TableCell>
                                                <TableCell>{log.biometricId}</TableCell>
                                                <TableCell>
                                                    {log.employeeId ? (
                                                        <span className="text-green-600 dark:text-green-400 font-medium">{log.employeeId}</span>
                                                    ) : (
                                                        <span className="text-amber-600 dark:text-amber-400 text-xs">Unmatched</span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="text-xs">
                                                        <div>{log.deviceName || 'Unknown'}</div>
                                                        <div className="text-muted-foreground">{log.deviceId}</div>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                                        log.punchType?.toUpperCase().includes('IN') ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' : 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'
                                                    }`}>
                                                        {log.punchType || 'IN'}
                                                    </span>
                                                </TableCell>
                                                <TableCell>
                                                    {log.syncStatus === 'success' ? (
                                                        <div className="flex items-center text-green-600 dark:text-green-400">
                                                            <CheckCircle2 className="w-4 h-4 mr-1" />
                                                            <span className="text-xs">Synced</span>
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center text-red-600 dark:text-red-400">
                                                            <XCircle className="w-4 h-4 mr-1" />
                                                            <span className="text-xs">Failed</span>
                                                        </div>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
