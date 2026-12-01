import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const RUNTIME_SUPABASE_STORAGE_KEY = 'sportlytm_supabase_runtime_cfg_v1';

let initialRecoveryDetected = (() => {
  if (typeof window === 'undefined') return false;
  try {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    return (
      hash.includes('type=recovery') ||
      new URLSearchParams(search).get('type') === 'recovery'
    );
  } catch {
    return false;
  }
})();

export function consumeInitialRecoveryFlag(): boolean {
  const detected = initialRecoveryDetected;
  initialRecoveryDetected = false;
  return detected;
}

export interface SupabaseConnectionConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'runtime';
}

function isPlaceholderOrInvalidUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return true;
  if (trimmed.includes('your-project-id.supabase.co')) return true;
  return false;
}

export function resolveSupabaseConfig(): SupabaseConnectionConfig | null {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  const envKey =
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

  if (
    envUrl &&
    envKey &&
    !isPlaceholderOrInvalidUrl(envUrl) &&
    envKey !== 'your-public-anon-key'
  ) {
    return {
      url: envUrl.trim(),
      anonKey: envKey.trim(),
      source: 'env',
    };
  }

  try {
    const raw = window.localStorage.getItem(RUNTIME_SUPABASE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
      if (
        parsed?.url &&
        parsed?.anonKey &&
        !isPlaceholderOrInvalidUrl(parsed.url) &&
        parsed.anonKey.trim().length > 15
      ) {
        return {
          url: parsed.url.trim(),
          anonKey: parsed.anonKey.trim(),
          source: 'runtime',
        };
      }
    }
  } catch {
    // Ignore storage read issues
  }

  return null;
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigSig = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = resolveSupabaseConfig();
  if (!cfg) {
    cachedClient = null;
    cachedConfigSig = '';
    return null;
  }

  const sig = `${cfg.url}::${cfg.anonKey}`;
  if (cachedClient && cachedConfigSig === sig) {
    return cachedClient;
  }

  cachedConfigSig = sig;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return cachedClient;
}

export function saveRuntimeSupabaseConfig(url: string, anonKey: string): void {
  window.localStorage.setItem(
    RUNTIME_SUPABASE_STORAGE_KEY,
    JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() })
  );
  cachedClient = null;
  cachedConfigSig = '';
}

export function clearRuntimeSupabaseConfig(): void {
  window.localStorage.removeItem(RUNTIME_SUPABASE_STORAGE_KEY);
  cachedClient = null;
  cachedConfigSig = '';
}
