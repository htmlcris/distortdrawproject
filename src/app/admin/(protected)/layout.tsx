import { redirect } from 'next/navigation';
import SignOutButton from '../login/SignOutButton';
import { verifyOwnerAccess } from '@/lib/supabase/owner-auth';

export default async function ProtectedAdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const access = await verifyOwnerAccess();

  if (access.status !== 'owner') {
    redirect('/admin/login');
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-8 flex flex-col gap-5 border-b border-[#262626] pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-2 font-mono text-micro font-bold uppercase tracking-[0.22em] text-distort-red-text">
            DISTORTDRAW STUDIO / OWNER
          </p>
          <h1 className="text-2xl font-black uppercase tracking-tight text-white">Panel administrativo</h1>
          <p className="mt-1 text-xs text-gray-500">{access.user.email}</p>
        </div>
        <SignOutButton />
      </header>
      {children}
    </div>
  );
}
