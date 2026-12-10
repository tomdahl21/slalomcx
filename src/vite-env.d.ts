/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ENABLE_PERSONAS?: string;
  readonly VITE_REPO_DRIVER?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}
