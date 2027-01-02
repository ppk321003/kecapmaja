ALTER TABLE public.ai_provider_usage
  DROP CONSTRAINT IF EXISTS ai_provider_usage_provider_check;

ALTER TABLE public.ai_provider_usage
  ADD CONSTRAINT ai_provider_usage_provider_check
  CHECK (provider IN (
    'openrouter',
    'openrouter2',
    'cloudflare',
    'gemini',
    'gemini2',
    'sambanova',
    'groq',
    'kilo',
    'anyapi',
    'nvidia',
    'bytez'
  ));
