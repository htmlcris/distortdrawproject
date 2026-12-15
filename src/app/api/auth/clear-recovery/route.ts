import { NextResponse } from 'next/server';

export async function POST() {
  const response = NextResponse.json({ ok: true });
  response.headers.set('Cache-Control', 'no-store, max-age=0');
  response.cookies.set('dd_recovery_session', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/admin/reset-password',
    maxAge: 0,
  });
  response.cookies.set('dd_customer_recovery', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/cuenta/nueva-contrasena',
    maxAge: 0,
  });
  return response;
}
