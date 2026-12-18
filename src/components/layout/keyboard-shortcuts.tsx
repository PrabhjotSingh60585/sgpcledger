'use client';

import * as React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useSidebar } from '@/components/ui/sidebar';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { SgpcGatewayDialog } from '@/components/desktop/sgpc-gateway-dialog';

export function KeyboardShortcuts() {
    const { toggleSidebar } = useSidebar();
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();
    const { keyboardShortcuts } = useData();
    const [gatewayOpen, setGatewayOpen] = React.useState(false);
    const [pinnedCodes, setPinnedCodes] = React.useState<string[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = localStorage.getItem('sgpc_web_pinned_commands');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });
    const [recentCodes, setRecentCodes] = React.useState<string[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = localStorage.getItem('sgpc_web_recent_commands');
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    React.useEffect(() => {
        const handleOpenSearch = () => setGatewayOpen(true);
        window.addEventListener('sgpc:open-universal-search', handleOpenSearch);
        return () => window.removeEventListener('sgpc:open-universal-search', handleOpenSearch);
    }, []);

    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || event.isComposing ||
                document.documentElement.dataset.sgpcFilePreviewOpen === '1') return;
            if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                if (!event.repeat) setGatewayOpen((open) => !open);
                return;
            }
            if (gatewayOpen) return;
            const target = event.target as HTMLElement | null;
            // Ignore shortcuts if user is typing in an input field
            if (
                target?.tagName === 'INPUT' ||
                target?.tagName === 'TEXTAREA' ||
                target?.isContentEditable
            ) {
                return;
            }

            const pressedKey = event.key.toLowerCase();
            const shortcut = (keyboardShortcuts || []).find(sc => {
                if (sc.disabled || sc.key !== pressedKey) return false;
                
                if (sc.modifier === 'alt') {
                    return event.altKey && !event.ctrlKey && !event.metaKey;
                }
                
                if (sc.modifier === 'cmd_ctrl') {
                    return (event.metaKey || event.ctrlKey) && !event.altKey;
                }
                
                // Plain key (modifier: null, e.g. F1) fires only with no modifier held.
                return !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
            });

            if (shortcut) {
                event.preventDefault();
                
                if (shortcut.action === 'openStaffProfileUpdate') {
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('sgpc-open-staff-profile-update'));
                    }
                    if (pathname !== '/dashboard/profile') {
                        router.push('/dashboard/profile');
                    }
                    toast({
                        title: 'Staff Profile Dossier',
                        description: 'Opening staff profile editor...',
                    });
                } else if (shortcut.action === 'openHelp') {
                    if (pathname !== '/dashboard/help') {
                        router.push('/dashboard/help');
                    }
                    toast({
                        title: 'Help Desk (F1)',
                        description: 'Opening user manual and help desk...',
                    });
                } else if (shortcut.action === 'newRecord') {
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('sgpc-new-record'));
                    }
                    toast({
                        title: 'New Record',
                        description: 'Open the create form for the current module.',
                    });
                } else if (shortcut.action === 'editRecord') {
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('sgpc-edit-record'));
                    }
                    toast({
                        title: 'Edit Current',
                        description: 'Enter edit mode for the current record/page.',
                    });
                } else if (shortcut.path) {
                    if (pathname !== shortcut.path) {
                         router.push(shortcut.path);
                         toast({
                            title: 'Navigating',
                            description: `Navigating to ${shortcut.label}...`,
                        });
                    }
                } else if (shortcut.action === 'toggleSidebar') {
                    toggleSidebar();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [toggleSidebar, router, toast, pathname, keyboardShortcuts, gatewayOpen]);

    return (
        <SgpcGatewayDialog
            open={gatewayOpen}
            onOpenChange={setGatewayOpen}
            pinnedCodes={pinnedCodes}
            recentCodes={recentCodes}
            onTogglePinCode={(code) => {
                setPinnedCodes((prev) => {
                    const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
                    try { localStorage.setItem('sgpc_web_pinned_commands', JSON.stringify(next)); } catch {}
                    return next;
                });
            }}
            onSelectCommand={(cmd) => {
                setRecentCodes((prev) => {
                    const next = [cmd.code, ...prev.filter((c) => c !== cmd.code)].slice(0, 10);
                    try { localStorage.setItem('sgpc_web_recent_commands', JSON.stringify(next)); } catch {}
                    return next;
                });
                router.push(cmd.path);
            }}
        />
    );
}
