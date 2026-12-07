import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userId = session.user.id;

    const groups = await prisma.group.findMany({
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                name: true,
                image: true,
              },
            },
          },
        },
        creator: {
          select: {
            id: true,
            username: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Aggregate trades for all group members in 2 lightweight SQL queries
    const allMemberIds = Array.from(
      new Set(groups.flatMap((g) => g.members.map((m) => m.userId)))
    );

    const statsByUser: Record<string, { totalTrades: number; wins: number; totalPnl: number }> = {};

    if (allMemberIds.length > 0) {
      const [totals, winTotals] = await Promise.all([
        prisma.trade.groupBy({
          by: ['userId'],
          where: { userId: { in: allMemberIds } },
          _count: { _all: true },
          _sum: { pnl: true },
        }),
        prisma.trade.groupBy({
          by: ['userId'],
          where: { userId: { in: allMemberIds }, pnl: { gt: 0 } },
          _count: { _all: true },
        }),
      ]);

      totals.forEach((row) => {
        statsByUser[row.userId] = {
          totalTrades: row._count._all,
          wins: 0,
          totalPnl: row._sum.pnl ?? 0,
        };
      });

      winTotals.forEach((row) => {
        if (!statsByUser[row.userId]) {
          statsByUser[row.userId] = { totalTrades: 0, wins: 0, totalPnl: 0 };
        }
        statsByUser[row.userId].wins = row._count._all;
      });
    }

    const formattedGroups = groups.map((g) => {
      const isJoined = g.members.some((m) => m.userId === userId);

      let groupTrades = 0;
      let groupWins = 0;
      let groupPnl = 0;

      g.members.forEach((m) => {
        const s = statsByUser[m.userId];
        if (s) {
          groupTrades += s.totalTrades;
          groupWins += s.wins;
          groupPnl += s.totalPnl;
        }
      });

      const winRate = groupTrades > 0 ? Math.round((groupWins / groupTrades) * 100) : 0;

      return {
        id: g.id,
        name: g.name,
        // Only reveal invite code to existing group members
        code: isJoined ? g.code : '••••••',
        description: g.description || '',
        membersCount: g.members.length,
        totalPnl: Number(groupPnl.toFixed(2)),
        winRate,
        isJoined,
        createdBy: g.createdBy,
        members: g.members.map((m) => ({
          id: m.user.id,
          username: m.user.username || '',
          fullName: m.user.name || '',
          avatarUrl: m.user.image || '',
          role: m.role.toLowerCase(),
          joinedAt: m.joinedAt.toISOString(),
        })),
      };
    });

    return NextResponse.json({ groups: formattedGroups });
  } catch (error) {
    console.error('Error fetching groups:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { name, description, code: rawCode } = await req.json();

    if (!name || typeof name !== 'string' || name.trim() === '') {
      return NextResponse.json({ error: 'Nama grup diperlukan' }, { status: 400 });
    }

    let code = '';
    if (typeof rawCode === 'string' && rawCode.trim() !== '') {
      const sanitized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (sanitized.length < 4 || sanitized.length > 6) {
        return NextResponse.json(
          { error: 'Kode grup harus terdiri dari 4 sampai 6 huruf/angka' },
          { status: 400 }
        );
      }
      const existing = await prisma.group.findUnique({ where: { code: sanitized } });
      if (existing) {
        return NextResponse.json(
          { error: 'Kode grup sudah digunakan. Pilih kode lain.' },
          { status: 409 }
        );
      }
      code = sanitized;
    } else {
      let isUnique = false;
      while (!isUnique) {
        code = Math.floor(100000 + Math.random() * 900000).toString();
        const existing = await prisma.group.findUnique({ where: { code } });
        if (!existing) isUnique = true;
      }
    }

    const newGroup = await prisma.group.create({
      data: {
        name: name.trim(),
        description: typeof description === 'string' ? description.trim() : '',
        code,
        createdBy: session.user.id,
        members: {
          create: {
            userId: session.user.id,
            role: 'ADMIN',
          },
        },
      },
      include: {
        members: true,
      },
    });

    return NextResponse.json({ success: true, group: newGroup }, { status: 201 });
  } catch (error) {
    console.error('Error creating group:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
