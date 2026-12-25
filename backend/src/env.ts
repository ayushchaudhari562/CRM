import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value || value.includes('[YOUR-PASSWORD]')) {
    throw new Error(`Missing env var ${name} (see backend/.env.example)`);
  }
  return value;
}

const isProduction = process.env.NODE_ENV === 'production';

// TEMPORARY dev login (fixed OTP) until Supabase phone OTP is enabled.
// On only when DEV_LOGIN_OTP is set AND not production. Remove both lines from .env to turn it off.
const devLoginOtp = !isProduction ? process.env.DEV_LOGIN_OTP?.trim() || null : null;
if (devLoginOtp && !/^\d{6}$/.test(devLoginOtp)) throw new Error('DEV_LOGIN_OTP must be 6 digits');
const devJwtSecret = devLoginOtp ? required('DEV_JWT_SECRET') : null;
if (devJwtSecret && devJwtSecret.length < 32) throw new Error('DEV_JWT_SECRET must be at least 32 characters');

// Store review account: ONE salesman number with a fixed code, so App Store / Play Store reviewers can log in
// (they cannot receive our WhatsApp code). On only when both are set; remove both to turn it off.
// Works only for a SALESMAN (see otp.ts), so it can never open a manager account or anyone else's data.
const demoPhone = process.env.DEMO_LOGIN_PHONE?.trim().replace(/\D/g, '') || null;
const demoOtp = process.env.DEMO_LOGIN_OTP?.trim() || null;
if (!!demoPhone !== !!demoOtp) throw new Error('DEMO_LOGIN_PHONE and DEMO_LOGIN_OTP must be set together');
if (demoPhone && !/^\d{10}$/.test(demoPhone)) throw new Error('DEMO_LOGIN_PHONE must be a 10-digit mobile number');
if (demoOtp && !/^\d{6}$/.test(demoOtp)) throw new Error('DEMO_LOGIN_OTP must be 6 digits');

const corsOrigins = (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);

export const env = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required('DATABASE_URL'),
  supabaseUrl: required('VITE_SUPABASE_URL'),
  supabaseKey: required('VITE_SUPABASE_PUBLISHABLE_KEY'),
  isProduction,
  // Comma-separated web origins allowed to call the API. Unset = allow any (fine for dev / native apps).
  corsOrigins: corsOrigins.length ? corsOrigins : null,
  // File storage. Unset key = uploads off (API still runs; files show as unavailable).
  storageKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
  storageBucket: process.env.STORAGE_BUCKET?.trim() || 'visit-files',
  devLoginOtp,
  devJwtSecret,
  demoLogin: (demoPhone && demoOtp ? { phone: `+91${demoPhone}`, otp: demoOtp } : null) as { phone: string; otp: string } | null,
  // Signs our access tokens and the OTP hashes. Without it, OTP login is off (the old logins keep working).
  authSecret: authSecret(),
  // Managers created at start-up (see admins.ts). Empty = none.
  adminPhones: process.env.ADMIN_PHONES?.trim() ?? '',
  messaging: messagingConfig(),
};

function authSecret() {
  const s = process.env.AUTH_SECRET?.trim();
  if (s && s.length < 32) throw new Error('AUTH_SECRET must be at least 32 characters');
  return s || null;
}

/** Who delivers WhatsApp messages. "mock" (default) only logs, so development never sends real messages. */
function messagingConfig() {
  const provider = (process.env.MESSAGING_PROVIDER?.trim() || 'mock') as 'mock' | 'meta';
  if (provider === 'mock') return { provider } as const;
  if (provider !== 'meta') throw new Error('MESSAGING_PROVIDER must be "mock" or "meta"');
  const need = (name: string) => {
    const v = process.env[name]?.trim().replace(/^"|"$/g, '');
    if (!v) throw new Error(`${name} is required when MESSAGING_PROVIDER=meta`);
    return v;
  };
  return {
    provider,
    token: need('WHATSAPP_TOKEN'), // permanent System User token
    phoneNumberId: need('WHATSAPP_PHONE_NUMBER_ID'), // the sender (Meta's ID, not the phone number)
    templates: {
      otp: need('WHATSAPP_OTP_TEMPLATE'),
      reminder: need('WHATSAPP_REMINDER_TEMPLATE'),
      route_alert: process.env.WHATSAPP_ROUTE_ALERT_TEMPLATE?.trim() || 'jta_route_alert',
      plan_salesman: process.env.WHATSAPP_PLAN_SALESMAN_TEMPLATE?.trim() || 'jta_plan_salesman',
      plan_manager: process.env.WHATSAPP_PLAN_MANAGER_TEMPLATE?.trim() || 'jta_plan_manager',
    },
    // A template exists per language code ("en" and "en_US" are different): it must match what Meta shows.
    languages: {
      otp: process.env.WHATSAPP_OTP_LANG?.trim() || process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en',
      reminder: process.env.WHATSAPP_REMINDER_LANG?.trim() || process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en',
      route_alert: process.env.WHATSAPP_ROUTE_ALERT_LANG?.trim() || process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en_US',
      plan_salesman: process.env.WHATSAPP_PLAN_SALESMAN_LANG?.trim() || process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en_US',
      plan_manager: process.env.WHATSAPP_PLAN_MANAGER_LANG?.trim() || process.env.WHATSAPP_TEMPLATE_LANG?.trim() || 'en_US',
    },
  } as const;
}
