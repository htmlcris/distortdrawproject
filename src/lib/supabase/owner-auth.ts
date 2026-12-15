import type { User } from '@supabase/supabase-js';
import { createSupabaseServerClient } from './server';

export type OwnerAccess =
  | { status: 'owner'; user: User }
  | { status: 'unauthenticated' }
  | { status: 'not-owner'; user: User }
  | { status: 'verification-error'; user?: User };

export async function verifyOwnerAccess(): Promise<OwnerAccess> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (!user) return { status: 'unauthenticated' };

  if (userError) {
    return { status: 'verification-error', user };
  }

  const { data: isOwner, error: ownerError } = await supabase.rpc('is_admin');

  if (ownerError) {
    console.error('Owner authorization RPC failed:', ownerError.code);
    return { status: 'verification-error', user };
  }

  return isOwner === true
    ? { status: 'owner', user }
    : { status: 'not-owner', user };
}
