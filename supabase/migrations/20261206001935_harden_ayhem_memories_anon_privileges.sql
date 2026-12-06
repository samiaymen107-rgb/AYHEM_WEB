-- Remove unnecessary anonymous privileges from the private cloud-memory table.
-- Authenticated CRUD remains governed by owner-scoped RLS policies.
REVOKE ALL PRIVILEGES ON TABLE public.ayhem_memories FROM anon;

COMMENT ON TABLE public.ayhem_memories IS
  'Private owner-scoped AYHEM memory. Anonymous role has no table privileges; authenticated access remains constrained by RLS owner policies.';
