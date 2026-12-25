ALTER TABLE public.ai_chat_activity
  ADD COLUMN IF NOT EXISTS user_message text,
  ADD COLUMN IF NOT EXISTS assistant_answer text;
