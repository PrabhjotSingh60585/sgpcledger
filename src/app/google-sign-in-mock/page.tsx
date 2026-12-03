'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { User, Eye, EyeOff } from 'lucide-react';

export default function GoogleSignInMock() {
    const [step, setStep] = React.useState(1);
    const [showPassword, setShowPassword] = React.useState(false);
    const isBlocked =
      process.env.NODE_ENV === 'production' ||
      (typeof window !== 'undefined' && !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname));

    if (isBlocked) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6 text-center text-slate-600">
                404 — Development mock route unavailable in production.
            </div>
        );
    }
    
    const handleComplete = () => {
        if (window.opener) {
            window.opener.postMessage('google-auth-success', window.location.origin);
            window.close();
        }
    };

    return (
        <div className="min-h-screen bg-[#f0f2f5] flex flex-col items-center justify-center p-4 text-slate-900 font-sans">
            <div className="w-full max-w-[450px] bg-white border rounded-lg p-10 shadow-md space-y-8">
                <div className="flex flex-col items-center space-y-4">
                    <svg viewBox="0 0 24 24" className="h-8 w-8">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    <h1 className="text-2xl font-medium">Sign in</h1>
                    <p className="text-base">to continue to S.G.P.C. LEDGER</p>
                </div>

                {step === 1 ? (
                    <div className="space-y-6">
                        <div className="flex flex-col space-y-2">
                            <div className="p-4 border rounded-md hover:bg-slate-50 cursor-pointer flex items-center gap-3 transition-colors" onClick={() => setStep(2)}>
                                <Avatar className="h-8 w-8">
                                    <AvatarFallback className="bg-blue-600 text-white text-xs">PS</AvatarFallback>
                                </Avatar>
                                <div className="text-sm">
                                    <p className="font-semibold text-slate-700">Institutional User</p>
                                    <p className="text-slate-500">account@sgpc.net</p>
                                </div>
                            </div>
                            <div className="p-4 border rounded-md hover:bg-slate-50 cursor-pointer flex items-center gap-3 transition-colors">
                                <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center">
                                    <User className="h-5 w-5 text-slate-600" />
                                </div>
                                <span className="text-sm font-medium text-slate-700">Use another account</span>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-6 animate-in fade-in slide-in-from-right-4">
                         <div className="flex items-center gap-2 p-1.5 pr-4 rounded-full border w-fit mx-auto bg-slate-50">
                            <Avatar className="h-6 w-6">
                                <AvatarFallback className="text-[10px] bg-blue-600 text-white">IU</AvatarFallback>
                            </Avatar>
                            <span className="text-sm font-medium truncate max-w-[200px]">account@sgpc.net</span>
                        </div>
                        <div className="space-y-6">
                            <div className="relative">
                                <input 
                                    type={showPassword ? "text" : "password"} 
                                    placeholder="Enter your password" 
                                    className="w-full p-3 border rounded focus:ring-2 focus:ring-blue-500 outline-none text-base" 
                                    defaultValue="password123"
                                />
                                <button 
                                    className="absolute right-3 top-3.5 text-slate-400"
                                    onClick={() => setShowPassword(!showPassword)}
                                >
                                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                                </button>
                            </div>
                            <div className="flex justify-between items-center pt-4">
                                <Button variant="link" className="p-0 h-auto text-blue-600 font-semibold text-sm">Forgot password?</Button>
                                <Button className="bg-blue-600 hover:bg-blue-700 px-8 h-10 font-semibold" onClick={handleComplete}>Next</Button>
                            </div>
                        </div>
                    </div>
                )}
                
                <p className="text-xs text-slate-500 pt-8 leading-relaxed">
                    To continue, Google will share your name, email address, language preference, and profile picture with S.G.P.C. LEDGER.
                </p>
            </div>
            
            <div className="w-full max-w-[450px] flex justify-between text-xs text-slate-500 mt-4 px-2">
                <div className="flex gap-4">
                    <span className="hover:text-slate-700 cursor-pointer">English (United States)</span>
                </div>
                <div className="flex gap-4">
                    <span className="hover:text-slate-700 cursor-pointer">Help</span>
                    <span className="hover:text-slate-700 cursor-pointer">Privacy</span>
                    <span className="hover:text-slate-700 cursor-pointer">Terms</span>
                </div>
            </div>
        </div>
    );
}