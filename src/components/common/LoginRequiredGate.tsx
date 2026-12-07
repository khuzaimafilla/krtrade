'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { Lock, Loader2, ArrowLeft } from 'lucide-react';

interface LoginRequiredGateProps {
  featureName?: string;
  description?: string;
}

export default function LoginRequiredGate({
  featureName = 'Fitur Komunitas & Trader Lain',
  description = 'Fitur ini melibatkan interaksi dan data trader lain. Silakan login menggunakan akun Discord Anda untuk mengaksesnya.',
}: LoginRequiredGateProps) {
  const { loginWithDiscord } = useAuth();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const handleLogin = async () => {
    setIsRedirecting(true);
    try {
      await loginWithDiscord();
    } catch {
      setIsRedirecting(false);
    }
  };

  return (
    <div className="min-h-[68vh] flex items-center justify-center p-4 animate-fade-in font-poppins">
      <div className="w-full max-w-md bg-white border border-[#E4E9E6] rounded-[2rem] shadow-xl shadow-slate-200/50 p-8 text-center relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-[#5865F2]/10 blur-2xl pointer-events-none -mr-14 -mt-14" />
        <div className="absolute bottom-0 left-0 w-32 h-32 rounded-full bg-[#05C46B]/10 blur-2xl pointer-events-none -ml-14 -mb-14" />

        <div className="relative z-10 flex flex-col items-center space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-amber-50 border border-amber-200 flex items-center justify-center shadow-sm">
            <Lock className="w-8 h-8 text-amber-500" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-extrabold uppercase tracking-wider">
              {featureName}
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#1E2923] font-montserrat">
              Login untuk mengakses fitur
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7C72] font-medium leading-relaxed">
              {description}
            </p>
          </div>

          <div className="w-full space-y-2.5 pt-2">
            <button
              type="button"
              onClick={handleLogin}
              disabled={isRedirecting}
              className="w-full py-3.5 px-5 rounded-2xl bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold text-sm shadow-md shadow-[#5865F2]/25 flex items-center justify-center gap-2.5 transition-all min-h-[48px] disabled:opacity-60"
            >
              {isRedirecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menghubungkan ke Discord...</span>
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" xmlns="http://www.w3.org/2000/svg">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057.102 18.08.114 18.102.13 18.115a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                  </svg>
                  <span>Login via Discord</span>
                </>
              )}
            </button>

            <Link
              href="/dashboard"
              className="w-full py-3 px-5 rounded-2xl bg-[#F8FAF9] hover:bg-[#E4E9E6]/60 border border-[#E4E9E6] text-[#6B7C72] font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
