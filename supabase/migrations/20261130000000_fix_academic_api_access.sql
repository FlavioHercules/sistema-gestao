ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS curso text;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.turma_disciplinas
TO authenticated;

CREATE OR REPLACE FUNCTION public.is_gestor_academico()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios
    WHERE id = auth.uid()
      AND tipo_usuario IN ('secretaria', 'coordenacao')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_gestor_academico() TO authenticated;

ALTER TABLE public.turma_disciplinas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "td_select" ON public.turma_disciplinas;
CREATE POLICY "td_select" ON public.turma_disciplinas
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "td_insert" ON public.turma_disciplinas;
CREATE POLICY "td_insert" ON public.turma_disciplinas
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gestor_academico());

NOTIFY pgrst, 'reload schema';
