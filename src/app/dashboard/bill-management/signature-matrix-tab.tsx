'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { FileCheck, PenTool, Search, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { UploadSignatureDialog } from './upload-signature-dialog';
import { hasPermission } from '@/lib/permission-presets';

export function SignatureMatrixTab() {
    const { teamMembers, allUsers, currentUserRole, currentUserProfile, selectedUserIdForAdmin } = useData();
    const [searchQuery, setSearchQuery] = React.useState('');

    const isAdmin = currentUserRole === 'admin';
    const isBranch = currentUserRole === 'branch';
    const canManageStaff = isAdmin || isBranch || hasPermission('canManageStaffProfiles', currentUserRole, currentUserProfile?.assignedDuties);

    const usersToDisplay = React.useMemo(() => {
        if (isAdmin) {
            // Admin sees all branch users
            let list = (allUsers || []).filter(u => u.role === 'branch');
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                list = list.filter(u => 
                    u.displayName?.toLowerCase().includes(q) || 
                    u.email?.toLowerCase().includes(q)
                );
            }
            return list.map(u => ({
                id: u.uid,
                name: u.displayName || 'Unnamed User',
                email: u.email || 'No email',
                role: 'Branch Manager',
                signatureURL: u.signatureURL
            }));
        }

        // Branch sees their team members
        let list = (teamMembers || []);
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(m => 
                m.name.toLowerCase().includes(q) || 
                m.email.toLowerCase().includes(q) || 
                m.role.toLowerCase().includes(q)
            );
        }
        return list.map(m => ({
            id: m.id,
            name: m.name,
            email: m.email,
            role: m.role,
            signatureURL: m.signatureURL
        }));
    }, [teamMembers, allUsers, isAdmin, searchQuery]);

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <CardTitle className="text-xl font-black">Authorized Signature Matrix</CardTitle>
                    <CardDescription className="font-medium">Maintain a reference registry of digital and physical signatures for audit verification.</CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        placeholder="Search signers..." 
                        className="pl-10 h-11 rounded-2xl bg-white dark:bg-slate-900 border-none shadow-inner"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden">
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50 border-none">
                            <TableRow className="border-none">
                                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-4">Signer Identity</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Institutional Role</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Specimen Signature</TableHead>
                                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {usersToDisplay.length > 0 ? (
                                usersToDisplay.map(user => (
                                    <TableRow key={user.id} className="border-muted/50 hover:bg-muted/10 transition-all">
                                        <TableCell className="pl-8 py-6">
                                            <div className="flex items-center gap-3">
                                                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-black text-xs">
                                                    {String(user?.name ?? '').trim().charAt(0) || 'U'}
                                                </div>
                                                <div>
                                                    <p className="font-black text-sm uppercase tracking-tight text-slate-900">{user.name}</p>
                                                    <p className="text-[10px] font-medium text-muted-foreground">{user.email}</p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="font-black text-[9px] uppercase border-primary/20 text-primary bg-primary/5 px-2">
                                                {user.role}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {user.signatureURL ? (
                                                <div className="relative mx-auto h-12 w-32 border-2 border-dashed border-muted bg-white rounded-lg overflow-hidden group">
                                                    <Image src={user.signatureURL} alt={`${user.name} signature`} fill className="object-contain p-1" />
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                                                        <FileCheck className="h-4 w-4 text-white" />
                                                    </div>
                                                </div>
                                            ) : (
                                                <span className="text-[10px] font-black uppercase tracking-tighter text-muted-foreground/40 italic">No Specimen Logged</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right pr-8">
                                            {canManageStaff ? (
                                                <UploadSignatureDialog user={user} />
                                            ) : (
                                                <Badge variant="outline" className="text-[9px] font-black uppercase border-slate-200 text-slate-400">Specimen Locked</Badge>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="h-64 text-center text-muted-foreground italic">
                                        <User className="h-10 w-10 mx-auto opacity-10 mb-4" />
                                        No staff members identified in this scope.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
