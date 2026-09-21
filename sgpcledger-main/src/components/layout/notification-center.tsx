
'use client';

import * as React from 'react';
import { 
    Bell, 
    X, 
    CheckCircle2, 
    Info, 
    AlertTriangle, 
    XCircle, 
    Trash2, 
    Clock,
    MailOpen
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type { Notification, NotificationType } from '@/lib/types';

const NotificationIcon = ({ type }: { type: NotificationType }) => {
    switch (type) {
        case 'success': return <CheckCircle2 className="h-4 w-4 text-green-500" />;
        case 'warning': return <AlertTriangle className="h-4 w-4 text-amber-500" />;
        case 'error': return <XCircle className="h-4 w-4 text-destructive" />;
        default: return <Info className="h-4 w-4 text-blue-500" />;
    }
};

export function NotificationCenter() {
    const { notifications, markNotificationAsRead, deleteNotification } = useData();
    
    const unreadCount = React.useMemo(() => 
        (notifications || []).filter(n => !n.read).length, 
    [notifications]);

    const sortedNotifications = React.useMemo(() => 
        [...(notifications || [])].sort((a, b) => 
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ), 
    [notifications]);

    const handleClearAll = () => {
        if (!notifications) return;
        notifications.forEach(n => deleteNotification(n.id));
    };

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="relative rounded-full text-muted-foreground hover:text-primary transition-all">
                    <Bell className="h-5 w-5" />
                    {unreadCount > 0 && (
                        <span className="absolute top-2 right-2 h-4 min-w-[16px] px-1 flex items-center justify-center bg-destructive text-destructive-foreground text-[10px] font-black rounded-full border-2 border-background animate-in zoom-in duration-300">
                            {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 sm:w-96 p-0 rounded-3xl border-primary/10 shadow-2xl overflow-hidden glass-card" align="end" sideOffset={8}>
                <div className="flex items-center justify-between p-4 bg-primary/5 border-b">
                    <div className="flex items-center gap-2">
                        <h3 className="font-black text-sm uppercase tracking-widest">Notification Hub</h3>
                        {unreadCount > 0 && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 h-4 font-black">{unreadCount} New</Badge>
                        )}
                    </div>
                    {notifications.length > 0 && (
                        <Button variant="ghost" size="sm" onClick={handleClearAll} className="h-7 text-[10px] font-black uppercase text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3 w-3 mr-1" /> Clear Hub
                        </Button>
                    )}
                </div>

                <ScrollArea className="h-[400px]">
                    {sortedNotifications.length > 0 ? (
                        <div className="divide-y divide-primary/5">
                            {sortedNotifications.map((n) => (
                                <div 
                                    key={n.id} 
                                    className={cn(
                                        "group p-4 flex gap-4 transition-colors relative hover:bg-primary/[0.02]",
                                        !n.read && "bg-primary/[0.03]"
                                    )}
                                    onClick={() => !n.read && markNotificationAsRead(n.id)}
                                >
                                    <div className="mt-1 shrink-0">
                                        <div className={cn(
                                            "h-8 w-8 rounded-xl flex items-center justify-center",
                                            n.type === 'success' ? "bg-green-100" :
                                            n.type === 'warning' ? "bg-amber-100" :
                                            n.type === 'error' ? "bg-red-100" : "bg-blue-100"
                                        )}>
                                            <NotificationIcon type={n.type} />
                                        </div>
                                    </div>
                                    
                                    <div className="flex-1 min-w-0 space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className={cn(
                                                "text-sm font-bold truncate",
                                                !n.read ? "text-slate-900 dark:text-slate-50" : "text-slate-600 dark:text-slate-400"
                                            )}>
                                                {n.title}
                                            </p>
                                            <span className="text-[10px] text-muted-foreground whitespace-nowrap font-medium flex items-center gap-1">
                                                <Clock className="h-2.5 w-2.5" />
                                                {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                                            {n.message}
                                        </p>
                                    </div>

                                    <div className="opacity-0 group-hover:opacity-100 absolute right-2 bottom-2 flex gap-1 transition-opacity">
                                        {!n.read && (
                                            <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full hover:bg-primary/10" onClick={(e) => { e.stopPropagation(); markNotificationAsRead(n.id); }}>
                                                <CheckCircle2 className="h-3 w-3 text-primary" />
                                            </Button>
                                        )}
                                        <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full hover:bg-destructive/10" onClick={(e) => { e.stopPropagation(); deleteNotification(n.id); }}>
                                            <X className="h-3 w-3 text-destructive" />
                                        </Button>
                                    </div>
                                    
                                    {!n.read && (
                                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r-full" />
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                            <div className="h-16 w-16 rounded-[2rem] bg-muted/50 flex items-center justify-center">
                                <MailOpen className="h-8 w-8 text-muted-foreground opacity-20" />
                            </div>
                            <div className="space-y-1">
                                <p className="font-black text-sm uppercase tracking-widest text-muted-foreground">Inbox Empty</p>
                                <p className="text-xs text-muted-foreground/60 font-medium">All system updates have been processed.</p>
                            </div>
                        </div>
                    )}
                </ScrollArea>
                
                <div className="p-3 border-t bg-muted/20 text-center">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter italic">Institutional Audit Feed v1.0</p>
                </div>
            </PopoverContent>
        </Popover>
    );
}
