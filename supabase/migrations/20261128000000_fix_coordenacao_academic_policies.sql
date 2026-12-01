ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS curso text;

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

DROP POLICY IF EXISTS "turma_insert" ON public.turmas;
CREATE POLICY "turma_insert" ON public.turmas
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "turma_update" ON public.turmas;
CREATE POLICY "turma_update" ON public.turmas
  FOR UPDATE TO authenticated
  USING (public.is_gestor_academico())
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "turma_delete" ON public.turmas;
CREATE POLICY "turma_delete" ON public.turmas
  FOR DELETE TO authenticated
  USING (public.is_gestor_academico());

DROP POLICY IF EXISTS "disc_insert" ON public.disciplinas;
CREATE POLICY "disc_insert" ON public.disciplinas
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "disc_update" ON public.disciplinas;
CREATE POLICY "disc_update" ON public.disciplinas
  FOR UPDATE TO authenticated
  USING (public.is_gestor_academico())
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "disc_delete" ON public.disciplinas;
CREATE POLICY "disc_delete" ON public.disciplinas
  FOR DELETE TO authenticated
  USING (public.is_gestor_academico());

DROP POLICY IF EXISTS "td_select" ON public.turma_disciplinas;
CREATE POLICY "td_select" ON public.turma_disciplinas
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "td_insert" ON public.turma_disciplinas;
CREATE POLICY "td_insert" ON public.turma_disciplinas
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "td_update" ON public.turma_disciplinas;
CREATE POLICY "td_update" ON public.turma_disciplinas
  FOR UPDATE TO authenticated
  USING (public.is_gestor_academico())
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "td_delete" ON public.turma_disciplinas;
CREATE POLICY "td_delete" ON public.turma_disciplinas
  FOR DELETE TO authenticated
  USING (public.is_gestor_academico());

DROP POLICY IF EXISTS "tp_insert" ON public.turma_professores;
CREATE POLICY "tp_insert" ON public.turma_professores
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "tp_update" ON public.turma_professores;
CREATE POLICY "tp_update" ON public.turma_professores
  FOR UPDATE TO authenticated
  USING (public.is_gestor_academico())
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "tp_delete" ON public.turma_professores;
CREATE POLICY "tp_delete" ON public.turma_professores
  FOR DELETE TO authenticated
  USING (public.is_gestor_academico());

DROP POLICY IF EXISTS "ptd_insert" ON public.professor_turma_disciplina;
CREATE POLICY "ptd_insert" ON public.professor_turma_disciplina
  FOR INSERT TO authenticated
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "ptd_update" ON public.professor_turma_disciplina;
CREATE POLICY "ptd_update" ON public.professor_turma_disciplina
  FOR UPDATE TO authenticated
  USING (public.is_gestor_academico())
  WITH CHECK (public.is_gestor_academico());

DROP POLICY IF EXISTS "ptd_delete" ON public.professor_turma_disciplina;
CREATE POLICY "ptd_delete" ON public.professor_turma_disciplina
  FOR DELETE TO authenticated
  USING (public.is_gestor_academico());
