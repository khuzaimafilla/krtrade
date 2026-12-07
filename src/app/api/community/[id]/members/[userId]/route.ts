import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';

export const dynamic = 'force-dynamic';

// DELETE /api/community/[id]/members/[userId] — kick a member (group creator only)
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; userId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: groupId, userId: targetUserId } = await params;

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, createdBy: true },
    });

    if (!group) {
      return NextResponse.json({ error: 'Grup tidak ditemukan' }, { status: 404 });
    }

    if (group.createdBy !== session.user.id) {
      return NextResponse.json({ error: 'Hanya pembuat grup yang dapat mengeluarkan anggota' }, { status: 403 });
    }

    if (targetUserId === group.createdBy) {
      return NextResponse.json({ error: 'Admin grup tidak dapat dikeluarkan' }, { status: 400 });
    }

    const deleted = await prisma.groupMember.deleteMany({
      where: {
        groupId,
        userId: targetUserId,
      },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ error: 'Anggota tidak ditemukan dalam grup' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error kicking member:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
