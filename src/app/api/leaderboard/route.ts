import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { LeaderboardEntry, TradingStyle } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const myId = session.user.id;

    // Run independent queries concurrently; aggregate trades in SQL instead of loading all trade rows
    const [users, tradeTotals, tradeWins, friendships, allMemberships] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          username: true,
          name: true,
          image: true,
          tradingStyle: true,
          bio: true,
        },
      }),
      prisma.trade.groupBy({
        by: ['userId'],
        _count: { _all: true },
        _sum: { pnl: true },
      }),
      prisma.trade.groupBy({
        by: ['userId'],
        where: { pnl: { gt: 0 } },
        _count: { _all: true },
      }),
      prisma.friendship.findMany({
        where: {
          OR: [{ requesterId: myId }, { addresseeId: myId }],
          status: 'ACCEPTED',
        },
        select: { requesterId: true, addresseeId: true },
      }),
      prisma.groupMember.findMany({
        select: { userId: true, groupId: true },
      }),
    ]);

    const totalsMap = new Map(
      tradeTotals.map((t) => [t.userId, { count: t._count._all, pnl: t._sum.pnl ?? 0 }])
    );
    const winsMap = new Map(tradeWins.map((w) => [w.userId, w._count._all]));

    const myFriendIds = new Set<string>();
    friendships.forEach((f) => {
      myFriendIds.add(f.requesterId === myId ? f.addresseeId : f.requesterId);
    });

    const userGroupsMap: Record<string, string[]> = {};
    allMemberships.forEach((m) => {
      if (!userGroupsMap[m.userId]) userGroupsMap[m.userId] = [];
      userGroupsMap[m.userId].push(m.groupId);
    });

    const entries: LeaderboardEntry[] = users.map((u) => {
      const stats = totalsMap.get(u.id);
      const totalTrades = stats?.count ?? 0;
      const totalPnl = Number((stats?.pnl ?? 0).toFixed(2));
      const wins = winsMap.get(u.id) ?? 0;
      const winRate = totalTrades > 0 ? Math.round((wins / totalTrades) * 100) : 0;

      return {
        id: u.id,
        rank: 0,
        username: u.username || '',
        fullName: u.name || u.username || 'Trader',
        avatarUrl: u.image || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.username || u.id}`,
        bio: u.bio || 'Trader aktif KRTrade Platform.',
        tradingStyle: (u.tradingStyle as TradingStyle) || 'Scalping',
        totalTrades,
        winRate,
        returnPercentage: 0,
        totalPnl,
        isFriend: myFriendIds.has(u.id),
        isMe: u.id === myId,
        groupIds: userGroupsMap[u.id] || [],
      };
    });

    // Sort by winRate (descending), then totalTrades (descending)
    entries.sort((a, b) => b.winRate - a.winRate || b.totalTrades - a.totalTrades);

    entries.forEach((e, idx) => {
      e.rank = idx + 1;
    });

    return NextResponse.json({ entries });
  } catch (error) {
    console.error('Leaderboard API error:', error);
    return NextResponse.json({ error: 'Failed to fetch leaderboard' }, { status: 500 });
  }
}
