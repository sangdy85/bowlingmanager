import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import prisma from '@/lib/prisma';

// The existing layout rule must also run before queries: Next can render page
// segments concurrently with layouts and serialize them into redirect responses.
export async function requireAdminPage() {
    const session = await auth();
    if (!session?.user?.id || session.user.role !== 'SUPER_ADMIN') redirect('/');
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
    if (user?.role !== 'SUPER_ADMIN') redirect('/');
}
