'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Camera, Upload, Trash2, X, Loader2, PenTool, CheckCircle2 } from 'lucide-react';
import { Label } from '@/components/ui/label';
import Image from 'next/image';

interface Signer {
    id: string;
    name: string;
    role: string;
    signatureURL?: string;
}

export function UploadSignatureDialog({ user }: { user: Signer }) {
    const { updateTeamMember, updateUserProfile, currentUserRole } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    const [isProcessing, setIsProcessing] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement | null>(null);
    const videoRef = React.useRef<HTMLVideoElement>(null);
    const [showCamera, setShowCamera] = React.useState(false);
    const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

    const isAdmin = currentUserRole === 'admin';

    const stopCamera = React.useCallback(() => {
        if (videoRef.current && videoRef.current.srcObject) {
            (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
            videoRef.current.srcObject = null;
        }
        setShowCamera(false);
    }, []);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                setPreviewUrl(event.target?.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleCameraOpen = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            setShowCamera(true);
            setTimeout(() => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            }, 100);
        } catch (error) {
            toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
        }
    };

    const handleCapture = () => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
            const dataUrl = canvas.toDataURL('image/png');
            setPreviewUrl(dataUrl);
            stopCamera();
        }
    };

    const handleSave = async () => {
        if (!previewUrl) return;
        setIsProcessing(true);
        try {
            if (isAdmin) {
                // Admin updating branch user profile
                await updateUserProfile({ signatureURL: previewUrl }, user.id);
            } else {
                // Branch updating team member
                await updateTeamMember(user.id, { signatureURL: previewUrl });
            }
            toast({ title: 'Success', description: `Specimen signature for ${user.name} recorded.` });
            setOpen(false);
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(val) => {
            setOpen(val);
            if (!val) {
                stopCamera();
                setPreviewUrl(null);
            }
        }}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 rounded-xl font-bold border-primary/20 text-primary hover:bg-primary/5">
                    {user.signatureURL ? 'Update Specimen' : 'Log Specimen'}
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg rounded-[2.5rem] border-none shadow-2xl overflow-hidden p-0">
                <DialogHeader className="p-8 bg-primary/5 border-b">
                    <DialogTitle className="text-xl font-black flex items-center gap-2">
                        <PenTool className="h-5 w-5 text-primary" />
                        Log Specimen Signature
                    </DialogTitle>
                    <DialogDescription className="font-medium">
                        Upload or capture a clean specimen of {user.name}&apos;s authorized signature for institutional audit.
                    </DialogDescription>
                </DialogHeader>

                <div className="p-8 space-y-6">
                    <div className="relative aspect-[3/1] w-full rounded-2xl border-4 border-dashed border-primary/10 bg-muted/20 flex flex-col items-center justify-center overflow-hidden group">
                        {previewUrl || user.signatureURL ? (
                            <>
                                <Image src={previewUrl || user.signatureURL || ''} alt="Specimen" fill className="object-contain p-4" />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <Button variant="destructive" size="icon" className="h-10 w-10 rounded-full" onClick={() => setPreviewUrl(null)}>
                                        <Trash2 className="h-5 w-5" />
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="text-center opacity-30">
                                <PenTool className="h-12 w-12 mx-auto text-primary mb-2" />
                                <p className="text-[10px] font-black uppercase tracking-widest">No specimen preview</p>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <Button variant="outline" className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2" onClick={() => fileInputRef.current?.click()}>
                            <Upload className="h-4 w-4" />
                            Choose File
                        </Button>
                        <Button variant="outline" className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-widest gap-2" onClick={handleCameraOpen}>
                            <Camera className="h-4 w-4" />
                            Open Lens
                        </Button>
                        <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                    </div>

                    {showCamera && (
                        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                            <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
                                <div className="flex justify-between items-center">
                                    <h3 className="text-xl font-black">Lens Capture</h3>
                                    <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                                </div>
                                <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                                <div className="flex gap-3">
                                    <Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Snap Signature</Button>
                                    <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-8 border-t bg-muted/5 gap-3">
                    <Button variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
                    <Button className="rounded-2xl font-black px-12 h-12 shadow-xl active:scale-95 transition-all" onClick={handleSave} disabled={isProcessing || !previewUrl}>
                        {isProcessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                        Record Specimen
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
