-- Migration: Add website and email_domain to leads
-- Date: 2026-03-19

ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS website TEXT DEFAULT NULL;

ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS email_domain VARCHAR(255) DEFAULT NULL;

