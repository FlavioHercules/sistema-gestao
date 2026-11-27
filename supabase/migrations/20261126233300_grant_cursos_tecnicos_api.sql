GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT
ON TABLE
  public.cursos_tecnicos,
  public.modulos_tecnicos,
  public.curso_tecnico_horarios
TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE
ON TABLE
  public.cursos_tecnicos,
  public.modulos_tecnicos,
  public.curso_tecnico_horarios
TO authenticated;

NOTIFY pgrst, 'reload schema';
