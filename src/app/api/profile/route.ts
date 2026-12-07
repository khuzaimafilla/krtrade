import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

// WAJIB: Memberitahu Next.js agar API Route ini dievaluasi secara dinamis saat runtime (bukan static build)
export const dynamic = 'force-dynamic';

const VALID_STYLES = new Set(['Scalping', 'Intraday', 'Swing Trade']);
const VALID_CURRENCIES = new Set(['USD', 'CENT', 'IDR']);
const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

// GET /api/profile — fetch current user's profile
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        username: true,
        tradingStyle: true,
        initialBalance: true,
        accountCurrency: true,
        bio: true,
        isOnboarded: true,
        createdAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({ user });
  } catch (error) {
    console.error('GET /api/profile error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// PATCH /api/profile — update profile fields
export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isOnboarded: true, username: true, tradingStyle: true },
    });

    if (!currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const body = await req.json();
    const {
      username,
      tradingStyle,
      initialBalance,
      accountCurrency,
      bio,
      name,
      isOnboarded,
    } = body;

    // Validate enums & numbers
    if (tradingStyle !== undefined && !VALID_STYLES.has(tradingStyle)) {
      return NextResponse.json({ error: 'Gaya trading tidak valid' }, { status: 400 });
    }

    if (accountCurrency !== undefined && !VALID_CURRENCIES.has(accountCurrency)) {
      return NextResponse.json({ error: 'Mata uang akun tidak valid' }, { status: 400 });
    }

    if (initialBalance !== undefined) {
      const numBalance = Number(initialBalance);
      if (!Number.isFinite(numBalance) || numBalance < 0) {
        return NextResponse.json({ error: 'Saldo awal tidak valid' }, { status: 400 });
      }
    }

    // Username & tradingStyle can only be set during initial onboarding (locked permanently afterward)
    const canSetLockedFields = !currentUser.isOnboarded;
    let validatedUsername: string | undefined;

    if (canSetLockedFields && typeof username === 'string' && username.trim() !== '') {
      const normalized = username.trim().toLowerCase();
      if (!USERNAME_REGEX.test(normalized)) {
        return NextResponse.json(
          { error: 'Username harus 3-24 karakter (huruf kecil, angka, underscore).' },
          { status: 400 }
        );
      }

      const existing = await prisma.user.findFirst({
        where: { username: normalized, NOT: { id: session.user.id } },
      });
      if (existing) {
        return NextResponse.json(
          { error: 'Username sudah digunakan. Pilih username lain.' },
          { status: 409 }
        );
      }
      validatedUsername = normalized;
    }

    const updated = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        ...(validatedUsername && { username: validatedUsername }),
        ...(canSetLockedFields && tradingStyle && { tradingStyle }),
        ...(initialBalance !== undefined && { initialBalance: Number(initialBalance) }),
        ...(accountCurrency && { accountCurrency }),
        ...(typeof bio === 'string' && { bio: bio.slice(0, 500) }),
        ...(typeof name === 'string' && name.trim() && { name: name.trim().slice(0, 100) }),
        ...(isOnboarded === true && { isOnboarded: true }),
      },
      select: {
        id: true,
        username: true,
        tradingStyle: true,
        initialBalance: true,
        accountCurrency: true,
        bio: true,
        isOnboarded: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/profile error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
