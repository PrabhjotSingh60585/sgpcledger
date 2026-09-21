'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { addDoc, collection, getDocs, query, where, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { firestore as db } from '@/firebase/firebase';
import { Copy, Key, Server, Webhook } from 'lucide-react';
import type { ApiKey } from '@/lib/types';

export default function ApiIntegrationPage() {
    const { currentUser, currentBranchId, currentUserRole, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin, isSuperAdmin } = useData();
    const isAdmin = currentUserRole === 'admin' || isSuperAdmin;
    const { toast } = useToast();
    const [apiKey, setApiKey] = React.useState<ApiKey | null>(null);
    const [loading, setLoading] = React.useState(true);
    const [isGenerating, setIsGenerating] = React.useState(false);
    const [isTesting, setIsTesting] = React.useState(false);
    
    const [webhookUrl, setWebhookUrl] = React.useState('');

    React.useEffect(() => {
        setWebhookUrl(`${window.location.origin}/api/attendance/biometric/sync`);
    }, []);

    React.useEffect(() => {
        if (!currentBranchId) return;
        
        const fetchApiKey = async () => {
            try {
                const q = query(collection(db, 'api_keys'), where('branchId', '==', currentBranchId));
                const snapshot = await getDocs(q);
                const activeDoc = snapshot.docs.find(d => d.data().status === 'active');
                if (activeDoc) {
                    setApiKey({ id: activeDoc.id, ...activeDoc.data() } as ApiKey);
                }
            } catch (error) {
                console.error("Error fetching API key:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchApiKey();
    }, [currentBranchId]);

    const generateApiKey = async () => {
        if (!currentBranchId || !currentUser?.uid) return;
        
        setIsGenerating(true);
        try {
            // Revoke old keys
            const q = query(collection(db, 'api_keys'), where('branchId', '==', currentBranchId));
            const snapshot = await getDocs(q);
            
            const activeDocs = snapshot.docs.filter(d => d.data().status === 'active');
            const batchPromises = activeDocs.map(d => updateDoc(doc(db, 'api_keys', d.id), { status: 'revoked' }));
            await Promise.all(batchPromises);

            // Generate new key (Random 32 char hex string)
            const array = new Uint8Array(16);
            crypto.getRandomValues(array);
            const newKey = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
            
            const newDocRef = await addDoc(collection(db, 'api_keys'), {
                branchId: currentBranchId,
                key: newKey,
                name: 'Biometric Default Key',
                status: 'active',
                createdAt: new Date().toISOString(),
                createdBy: currentUser.uid,
            });

            setApiKey({
                id: newDocRef.id,
                branchId: currentBranchId,
                key: newKey,
                name: 'Biometric Default Key',
                status: 'active',
                createdAt: new Date().toISOString(),
                createdBy: currentUser.uid,
            });

            toast({ title: 'Success', description: 'New API Key generated successfully.' });
        } catch (error) {
            console.error("Error generating API key:", error);
            toast({ variant: 'destructive', title: 'Error', description: `Failed to generate API Key: ${error instanceof Error ? error.message : String(error)}` });
        } finally {
            setIsGenerating(false);
        }
    };

    const runLiveTest = async () => {
        if (!apiKey || !currentBranchId) return;
        setIsTesting(true);
        try {
            const res = await fetch('/api/biometric/test', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey.key}`
                },
                body: JSON.stringify({ branchId: currentBranchId })
            });
            const data = await res.json();
            if (res.ok) {
                toast({ title: 'Test Successful', description: 'API Endpoint successfully received and processed the test payload.' });
            } else {
                toast({ variant: 'destructive', title: 'Test Failed', description: data.error || 'The test request failed.' });
            }
        } catch (error) {
            toast({ variant: 'destructive', title: 'Test Error', description: String(error) });
        } finally {
            setIsTesting(false);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast({ title: 'Copied', description: 'Copied to clipboard.' });
    };

    if (loading && currentBranchId) return <div className="p-8 text-center text-muted-foreground">Loading API configuration...</div>;

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                        API Integration
                    </h1>
                    <p className="text-muted-foreground">
                        Configure Third-Party API settings for biometric devices.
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
                    <p className="text-muted-foreground font-medium">Please select a specific branch above to configure its API Key.</p>
                </div>
            ) : (
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Key className="w-5 h-5 text-primary" /> Authentication Key</CardTitle>
                        <CardDescription>
                            Generate an API Key to authenticate your biometric software (Attendance.in).
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {apiKey ? (
                            <div className="p-4 bg-muted rounded-md space-y-2">
                                <p className="text-sm font-medium text-muted-foreground">Active Bearer Token</p>
                                <div className="flex items-center justify-between bg-background p-2 border rounded">
                                    <code className="text-sm font-mono break-all">{apiKey.key}</code>
                                    <Button variant="ghost" size="icon" onClick={() => copyToClipboard(apiKey.key)}>
                                        <Copy className="w-4 h-4" />
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground mt-2">
                                    Created at: {new Date(apiKey.createdAt).toLocaleString()}
                                </p>
                            </div>
                        ) : (
                            <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-800 dark:text-yellow-200 rounded-md text-sm">
                                No active API key found. Generate one to connect your devices.
                            </div>
                        )}
                        <div className="flex gap-2">
                            <Button onClick={generateApiKey} disabled={isGenerating}>
                                {apiKey ? 'Regenerate Key' : 'Generate API Key'}
                            </Button>
                            {apiKey && (
                                <Button variant="secondary" onClick={runLiveTest} disabled={isTesting}>
                                    {isTesting ? 'Testing...' : 'Test Connection'}
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Webhook className="w-5 h-5 text-primary" /> Endpoint URL</CardTitle>
                        <CardDescription>
                            Configure this URL in your Attendance.in Third-party API Integration page.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                         <div className="p-4 bg-muted rounded-md space-y-2">
                                <p className="text-sm font-medium text-muted-foreground">API URL (HTTP POST)</p>
                                <div className="flex items-center justify-between bg-background p-2 border rounded">
                                    <code className="text-sm font-mono text-primary break-all">{webhookUrl}</code>
                                    <Button variant="ghost" size="icon" onClick={() => copyToClipboard(webhookUrl)}>
                                        <Copy className="w-4 h-4" />
                                    </Button>
                                </div>
                            </div>
                            
                            <div className="text-sm space-y-2 mt-4 text-muted-foreground">
                                <p><strong>Instructions for Attendance.in:</strong></p>
                                <ul className="list-disc pl-5 space-y-1">
                                    <li>Set <strong>Request Method</strong> to POST.</li>
                                    <li>Set <strong>Auth Type</strong> to Bearer token and paste the key.</li>
                                    <li>Set <strong>Content-Type</strong> to application/json.</li>
                                    <li>Enable <strong>Active Parallel Third-party API Transfer</strong>.</li>
                                </ul>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}
