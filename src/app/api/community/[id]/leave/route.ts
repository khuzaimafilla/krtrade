import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';

export const dynamic = 'force-dynamic';

// POST /api/community/[id]/leave — allow a non-creator member to leave the group
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: groupId } = await params;

    const group = await prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, createdBy: true },
    });

    if (!group) {
      return NextResponse.json({ error: 'Grup tidak ditemukan' }, { status: 404 });
    }

    if (group.createdBy === session.user.id) {
      return NextResponse.json(
        { error: 'Admin tidak bisa keluar dari grup sendiri. Hapus grup untuk menutupnya.' },
        { status: 400 }
      );
    }

    const deleted = await prisma.groupMember.deleteMany({
      where: {
        groupId,
        userId: session.user.id,
      },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ error: 'Anda bukan anggota grup ini' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error leaving group:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
