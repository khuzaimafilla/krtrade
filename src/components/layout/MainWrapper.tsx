'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';

export default function MainWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullWidthPage = pathname === '/chart';

  // Lock body height to exact viewport on /chart so flexbox fills 100% with zero outer scrollbar
  useEffect(() => {
    if (!isFullWidthPage) return;
    document.body.classList.add('h-dvh', 'overflow-hidden');
    return () => {
      document.body.classList.remove('h-dvh', 'overflow-hidden');
    };
  }, [isFullWidthPage]);

  if (isFullWidthPage) {
    return (
      <main className="flex-1 min-h-0 w-full max-w-[1920px] mx-auto px-2 sm:px-2.5 pt-1.5 pb-16 md:pb-2 overflow-hidden flex flex-col">
        {children}
      </main>
    );
  }

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-20 md:pb-8">
      {children}
    </main>
  );
}
