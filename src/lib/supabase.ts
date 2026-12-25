import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertPublicKey } from './adminAuth';

// Frontend client: only the public anon/publishable key belongs here.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (anonKey) assertPublicKey(anonKey);

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;
