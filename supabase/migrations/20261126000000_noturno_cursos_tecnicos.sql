ALTER TABLE public.turmas
  ADD COLUMN IF NOT EXISTS curso text,
  ADD COLUMN IF NOT EXISTS ano text,
  ADD COLUMN IF NOT EXISTS turno text,
  ADD COLUMN IF NOT EXISTS nivel_ensino text,
  ADD COLUMN IF NOT EXISTS curso_tecnico_id uuid;

CREATE TABLE IF NOT EXISTS public.cursos_tecnicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL UNIQUE,
  carga_horaria_total integer NOT NULL CHECK (carga_horaria_total > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (lower(nome) !~ '(ensino[[:space:]]+m[eé]dio|m[eé]dio[[:space:]]+integrado|2[ºo][[:space:]]+grau)')
);

CREATE TABLE IF NOT EXISTS public.modulos_tecnicos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_tecnico_id uuid NOT NULL REFERENCES public.cursos_tecnicos(id) ON DELETE CASCADE,
  nome text NOT NULL,
  ordem integer NOT NULL DEFAULT 1 CHECK (ordem > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (curso_tecnico_id, nome),
  UNIQUE (curso_tecnico_id, ordem)
);

ALTER TABLE public.disciplinas
  ADD COLUMN IF NOT EXISTS curso_tecnico_id uuid REFERENCES public.cursos_tecnicos(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS modulo_tecnico_id uuid REFERENCES public.modulos_tecnicos(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS aulas_semanais integer;

ALTER TABLE public.notas
  ADD COLUMN IF NOT EXISTS disciplina_id uuid REFERENCES public.disciplinas(id) ON DELETE SET NULL;

ALTER TABLE public.horarios
  ADD COLUMN IF NOT EXISTS disciplina_id uuid REFERENCES public.disciplinas(id) ON DELETE SET NULL;

DO $$
DECLARE
  constraint_record record;
BEGIN
  FOR constraint_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.disciplinas'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (nome)'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.disciplinas DROP CONSTRAINT %I',
      constraint_record.conname
    );
  END LOOP;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS disciplinas_nome_sem_curso_tecnico_key
  ON public.disciplinas (nome)
  WHERE curso_tecnico_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS disciplinas_nome_curso_tecnico_key
  ON public.disciplinas (nome, curso_tecnico_id)
  WHERE curso_tecnico_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.curso_tecnico_horarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  curso_tecnico_id uuid NOT NULL REFERENCES public.cursos_tecnicos(id) ON DELETE CASCADE,
  dia_semana text NOT NULL CHECK (dia_semana IN ('Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado')),
  numero_aula integer NOT NULL CHECK (numero_aula > 0),
  hora_inicio time NOT NULL,
  hora_fim time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_inicio < hora_fim),
  UNIQUE (curso_tecnico_id, dia_semana, numero_aula)
);

UPDATE public.turmas
SET turno = CASE
  WHEN lower(nome) LIKE '%noturno%' OR lower(nome) LIKE '%noite%' THEN 'noturno'
  WHEN lower(nome) LIKE '%vespertino%' OR lower(nome) LIKE '%tarde%' THEN 'vespertino'
  ELSE 'matutino'
END
WHERE turno IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.turmas
    WHERE turno = 'noturno'
      AND lower(concat_ws(' ', nome, curso)) ~ '(ensino[[:space:]]+m[eé]dio|m[eé]dio[[:space:]]+integrado|2[ºo][[:space:]]+grau)'
  ) THEN
    RAISE EXCEPTION 'Há turmas de Ensino Médio identificadas como noturnas. Corrija ou transfira esses registros antes de aplicar a regra de cursos técnicos noturnos.';
  END IF;
END;
$$;

UPDATE public.turmas
SET nivel_ensino = CASE WHEN turno = 'noturno' THEN 'tecnico' ELSE 'medio_integrado' END
WHERE nivel_ensino IS NULL;

UPDATE public.turmas
SET curso = COALESCE(
  NULLIF(btrim(curso), ''),
  NULLIF(btrim(regexp_replace(nome, '\s+(1º|2º|3º|1|2|3).*$|\s*\((noturno|vespertino|matutino)\)\s*$', '', 'i')), ''),
  btrim(nome)
)
WHERE turno = 'noturno'
  AND NULLIF(btrim(curso), '') IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.turmas
    WHERE turno = 'noturno'
      AND lower(curso) !~ '(agropecu[aá]ria|nutri[cç][aã]o|seguran[cç]a do trabalho|edifica[cç][oõ]es|inform[aá]tica)'
  ) THEN
    RAISE EXCEPTION 'Há turmas noturnas cujo curso não pode ser confirmado como técnico. Revise esses registros antes de migrar o turno noturno.';
  END IF;
END;
$$;

INSERT INTO public.cursos_tecnicos (nome, carga_horaria_total)
SELECT DISTINCT btrim(curso), 1200
FROM public.turmas
WHERE turno = 'noturno'
  AND NULLIF(btrim(curso), '') IS NOT NULL
ON CONFLICT (nome) DO NOTHING;

UPDATE public.turmas AS turma
SET curso_tecnico_id = curso.id
FROM public.cursos_tecnicos AS curso
WHERE turma.turno = 'noturno'
  AND turma.curso_tecnico_id IS NULL
  AND lower(btrim(turma.curso)) = lower(curso.nome);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.turma_disciplinas AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
    WHERE turma.turno = 'noturno'
      AND (
        disciplina.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR disciplina.modulo_tecnico_id IS NULL
        OR disciplina.carga_horaria IS NULL
        OR disciplina.aulas_semanais IS NULL
      )
    UNION ALL
    SELECT 1
    FROM public.atividades AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
    WHERE turma.turno = 'noturno'
      AND (
        disciplina.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR disciplina.modulo_tecnico_id IS NULL
        OR disciplina.carga_horaria IS NULL
        OR disciplina.aulas_semanais IS NULL
      )
    UNION ALL
    SELECT 1
    FROM public.notas AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
    WHERE turma.turno = 'noturno'
      AND (
        disciplina.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR disciplina.modulo_tecnico_id IS NULL
        OR disciplina.carga_horaria IS NULL
        OR disciplina.aulas_semanais IS NULL
      )
    UNION ALL
    SELECT 1
    FROM public.professor_turma_disciplina AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
    WHERE turma.turno = 'noturno'
      AND (
        disciplina.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR disciplina.modulo_tecnico_id IS NULL
        OR disciplina.carga_horaria IS NULL
        OR disciplina.aulas_semanais IS NULL
      )
    UNION ALL
    SELECT 1
    FROM public.horarios AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
    WHERE turma.turno = 'noturno'
      AND (
        disciplina.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR disciplina.modulo_tecnico_id IS NULL
        OR disciplina.carga_horaria IS NULL
        OR disciplina.aulas_semanais IS NULL
      )
  ) THEN
    RAISE EXCEPTION 'Há disciplinas ou vínculos legados em turmas noturnas que não pertencem a uma matriz técnica completa. Revise-os antes da migração; nenhum registro foi removido.';
  END IF;
END;
$$;

ALTER TABLE public.turmas
  ALTER COLUMN turno SET DEFAULT 'matutino',
  ALTER COLUMN turno SET NOT NULL,
  ALTER COLUMN nivel_ensino SET DEFAULT 'medio_integrado',
  ALTER COLUMN nivel_ensino SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.turmas'::regclass
      AND conname = 'turmas_turno_valid_check'
  ) THEN
    ALTER TABLE public.turmas
      ADD CONSTRAINT turmas_turno_valid_check
      CHECK (turno IN ('matutino', 'vespertino', 'noturno'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.turmas'::regclass
      AND conname = 'turmas_nivel_ensino_valid_check'
  ) THEN
    ALTER TABLE public.turmas
      ADD CONSTRAINT turmas_nivel_ensino_valid_check
      CHECK (nivel_ensino IN ('medio', 'medio_integrado', 'tecnico'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.turmas'::regclass
      AND conname = 'turmas_noturno_exclusivamente_tecnico_check'
  ) THEN
    ALTER TABLE public.turmas
      ADD CONSTRAINT turmas_noturno_exclusivamente_tecnico_check
      CHECK (
        turno <> 'noturno'
        OR (nivel_ensino = 'tecnico' AND curso_tecnico_id IS NOT NULL)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.turmas'::regclass
      AND conname = 'turmas_curso_tecnico_id_fkey'
  ) THEN
    ALTER TABLE public.turmas
      ADD CONSTRAINT turmas_curso_tecnico_id_fkey
      FOREIGN KEY (curso_tecnico_id)
      REFERENCES public.cursos_tecnicos(id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.disciplinas'::regclass
      AND conname = 'disciplinas_carga_horaria_tecnica_check'
  ) THEN
    ALTER TABLE public.disciplinas
      ADD CONSTRAINT disciplinas_carga_horaria_tecnica_check
      CHECK (
        curso_tecnico_id IS NULL
        OR (carga_horaria IS NOT NULL AND carga_horaria > 0)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.disciplinas'::regclass
      AND conname = 'disciplinas_aulas_semanais_tecnicas_check'
  ) THEN
    ALTER TABLE public.disciplinas
      ADD CONSTRAINT disciplinas_aulas_semanais_tecnicas_check
      CHECK (
        curso_tecnico_id IS NULL
        OR (aulas_semanais IS NOT NULL AND aulas_semanais > 0)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.disciplinas'::regclass
      AND conname = 'disciplinas_modulo_tecnico_obrigatorio_check'
  ) THEN
    ALTER TABLE public.disciplinas
      ADD CONSTRAINT disciplinas_modulo_tecnico_obrigatorio_check
      CHECK (
        (curso_tecnico_id IS NULL AND modulo_tecnico_id IS NULL)
        OR (curso_tecnico_id IS NOT NULL AND modulo_tecnico_id IS NOT NULL)
      );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_disciplina_tecnica()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.curso_tecnico_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.modulos_tecnicos AS modulo
    WHERE modulo.id = NEW.modulo_tecnico_id
      AND modulo.curso_tecnico_id = NEW.curso_tecnico_id
  ) THEN
    RAISE EXCEPTION 'O módulo informado não pertence ao curso técnico selecionado.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.turma_disciplinas AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text::text
    WHERE vinculo.disciplina_id::text = NEW.id::text
      AND turma.turno = 'noturno'
      AND (
        NEW.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR NEW.modulo_tecnico_id IS NULL
        OR NEW.carga_horaria IS NULL
        OR NEW.aulas_semanais IS NULL
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.atividades AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    WHERE vinculo.disciplina_id::text = NEW.id::text
      AND turma.turno = 'noturno'
      AND (
        NEW.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR NEW.modulo_tecnico_id IS NULL
        OR NEW.carga_horaria IS NULL
        OR NEW.aulas_semanais IS NULL
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.notas AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    WHERE vinculo.disciplina_id::text = NEW.id::text
      AND turma.turno = 'noturno'
      AND (
        NEW.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR NEW.modulo_tecnico_id IS NULL
        OR NEW.carga_horaria IS NULL
        OR NEW.aulas_semanais IS NULL
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.professor_turma_disciplina AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    WHERE vinculo.disciplina_id::text = NEW.id::text
      AND turma.turno = 'noturno'
      AND (
        NEW.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR NEW.modulo_tecnico_id IS NULL
        OR NEW.carga_horaria IS NULL
        OR NEW.aulas_semanais IS NULL
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.horarios AS vinculo
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    WHERE vinculo.disciplina_id::text = NEW.id::text
      AND turma.turno = 'noturno'
      AND (
        NEW.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR NEW.modulo_tecnico_id IS NULL
        OR NEW.carga_horaria IS NULL
        OR NEW.aulas_semanais IS NULL
      )
  ) THEN
    RAISE EXCEPTION 'Não é possível remover uma disciplina da matriz técnica enquanto estiver vinculada a uma turma noturna.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_modulo_tecnico()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1
      FROM public.disciplinas AS disciplina
      WHERE disciplina.modulo_tecnico_id = OLD.id
        AND (
          EXISTS (SELECT 1 FROM public.turma_disciplinas WHERE disciplina_id::text = disciplina.id::text)
          OR EXISTS (SELECT 1 FROM public.professor_turma_disciplina WHERE disciplina_id::text = disciplina.id::text)
          OR EXISTS (SELECT 1 FROM public.horarios WHERE disciplina_id::text = disciplina.id::text)
          OR EXISTS (SELECT 1 FROM public.atividades WHERE disciplina_id::text = disciplina.id::text)
          OR EXISTS (SELECT 1 FROM public.notas WHERE disciplina_id::text = disciplina.id::text)
        )
    ) THEN
      RAISE EXCEPTION 'Não é possível excluir um módulo com disciplinas já usadas em turmas, horários, atividades ou notas.';
    END IF;

    RETURN OLD;
  END IF;

  IF NEW.curso_tecnico_id IS DISTINCT FROM OLD.curso_tecnico_id THEN
    RAISE EXCEPTION 'Um módulo não pode ser transferido para outro curso técnico.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.disciplinas AS disciplina
    JOIN public.turma_disciplinas AS vinculo ON vinculo.disciplina_id = disciplina.id
    JOIN public.turmas AS turma ON turma.id::text = vinculo.turma_id::text
    WHERE disciplina.modulo_tecnico_id = NEW.id
      AND turma.turno = 'noturno'
      AND (
        NEW.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
        OR disciplina.curso_tecnico_id IS DISTINCT FROM turma.curso_tecnico_id
      )
  ) THEN
    RAISE EXCEPTION 'Não é possível mover o módulo para outro curso enquanto suas disciplinas estiverem vinculadas a turmas noturnas.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_disciplina_delete()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.turma_disciplinas
    WHERE disciplina_id = OLD.id
    UNION ALL
    SELECT 1
    FROM public.professor_turma_disciplina
    WHERE disciplina_id = OLD.id
    UNION ALL
    SELECT 1
    FROM public.horarios
    WHERE disciplina_id = OLD.id
    UNION ALL
    SELECT 1
    FROM public.atividades
    WHERE disciplina_id = OLD.id
    UNION ALL
    SELECT 1
    FROM public.notas
    WHERE disciplina_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'Não é possível excluir uma disciplina já usada em turmas, horários, atividades ou notas.';
  END IF;

  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_turma_noturna()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  curso_tecnico_nome text;
BEGIN
  IF NEW.curso_tecnico_id IS NOT NULL THEN
    SELECT nome
    INTO curso_tecnico_nome
    FROM public.cursos_tecnicos
    WHERE id = NEW.curso_tecnico_id;
  END IF;

  IF NEW.turno = 'noturno' AND (
    NEW.nivel_ensino <> 'tecnico'
    OR NEW.curso_tecnico_id IS NULL
    OR curso_tecnico_nome IS NULL
    OR lower(btrim(NEW.curso)) IS DISTINCT FROM lower(btrim(curso_tecnico_nome))
  ) THEN
    RAISE EXCEPTION 'O turno noturno aceita exclusivamente turmas vinculadas a um curso técnico cadastrado.';
  END IF;

  IF NEW.turno = 'noturno' AND EXISTS (
    SELECT 1
    FROM public.turma_disciplinas AS vinculo
    JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
    WHERE vinculo.turma_id::text = NEW.id::text
      AND (
        disciplina.curso_tecnico_id IS DISTINCT FROM NEW.curso_tecnico_id
        OR disciplina.modulo_tecnico_id IS NULL
        OR disciplina.carga_horaria IS NULL
        OR disciplina.aulas_semanais IS NULL
      )
  ) THEN
    RAISE EXCEPTION 'A turma noturna só pode conter disciplinas completas da matriz do seu curso técnico.';
  END IF;

  IF NEW.turno = 'noturno' AND (
    EXISTS (
      SELECT 1
      FROM public.professor_turma_disciplina AS vinculo
      JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
      WHERE vinculo.turma_id::text = NEW.id::text
        AND (
          disciplina.curso_tecnico_id IS DISTINCT FROM NEW.curso_tecnico_id
          OR disciplina.modulo_tecnico_id IS NULL
          OR disciplina.carga_horaria IS NULL
          OR disciplina.aulas_semanais IS NULL
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.atividades AS vinculo
      JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
      WHERE vinculo.turma_id::text = NEW.id::text
        AND (
          disciplina.curso_tecnico_id IS DISTINCT FROM NEW.curso_tecnico_id
          OR disciplina.modulo_tecnico_id IS NULL
          OR disciplina.carga_horaria IS NULL
          OR disciplina.aulas_semanais IS NULL
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.notas AS vinculo
      JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
      WHERE vinculo.turma_id::text = NEW.id::text
        AND (
          disciplina.curso_tecnico_id IS DISTINCT FROM NEW.curso_tecnico_id
          OR disciplina.modulo_tecnico_id IS NULL
          OR disciplina.carga_horaria IS NULL
          OR disciplina.aulas_semanais IS NULL
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.horarios AS vinculo
      JOIN public.disciplinas AS disciplina ON disciplina.id::text = vinculo.disciplina_id::text
      WHERE vinculo.turma_id::text = NEW.id::text
        AND (
          disciplina.curso_tecnico_id IS DISTINCT FROM NEW.curso_tecnico_id
          OR disciplina.modulo_tecnico_id IS NULL
          OR disciplina.carga_horaria IS NULL
          OR disciplina.aulas_semanais IS NULL
        )
    )
  ) THEN
    RAISE EXCEPTION 'A turma noturna só pode conter vínculos e horários da matriz do seu curso técnico.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_turmas_curso_tecnico_nome()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.nome IS DISTINCT FROM OLD.nome THEN
    UPDATE public.turmas
    SET curso = NEW.nome
    WHERE curso_tecnico_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_vinculo_disciplina_noturna()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  turma_curso_id uuid;
  turma_turno text;
BEGIN
  IF NEW.disciplina_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT turno, curso_tecnico_id
  INTO turma_turno, turma_curso_id
  FROM public.turmas
  WHERE id::text = NEW.turma_id::text;

  IF turma_turno = 'noturno' AND NOT EXISTS (
    SELECT 1
    FROM public.disciplinas AS disciplina
    WHERE disciplina.id::text = NEW.disciplina_id::text
      AND disciplina.curso_tecnico_id = turma_curso_id
      AND EXISTS (
        SELECT 1
        FROM public.modulos_tecnicos AS modulo
        WHERE modulo.id = disciplina.modulo_tecnico_id
          AND modulo.curso_tecnico_id = disciplina.curso_tecnico_id
      )
      AND disciplina.carga_horaria > 0
      AND disciplina.aulas_semanais > 0
  ) THEN
    RAISE EXCEPTION 'O turno noturno aceita apenas disciplinas com módulo, carga horária e aulas semanais da matriz do mesmo curso técnico.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_horario_curso_tecnico_noturno()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.curso_tecnico_horarios AS horario
    WHERE horario.curso_tecnico_id = NEW.curso_tecnico_id
      AND horario.dia_semana = NEW.dia_semana
      AND horario.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND NEW.hora_inicio < horario.hora_fim
      AND NEW.hora_fim > horario.hora_inicio
  ) THEN
    RAISE EXCEPTION 'Este horário se sobrepõe a outra aula do curso no mesmo dia.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_disciplina_tecnica ON public.disciplinas;
CREATE TRIGGER trg_validate_disciplina_tecnica
BEFORE INSERT OR UPDATE ON public.disciplinas
FOR EACH ROW EXECUTE FUNCTION public.validate_disciplina_tecnica();

DROP TRIGGER IF EXISTS trg_protect_disciplina_delete ON public.disciplinas;
CREATE TRIGGER trg_protect_disciplina_delete
BEFORE DELETE ON public.disciplinas
FOR EACH ROW EXECUTE FUNCTION public.protect_disciplina_delete();

DROP TRIGGER IF EXISTS trg_validate_modulo_tecnico ON public.modulos_tecnicos;
CREATE TRIGGER trg_validate_modulo_tecnico
BEFORE UPDATE OR DELETE ON public.modulos_tecnicos
FOR EACH ROW EXECUTE FUNCTION public.validate_modulo_tecnico();

DROP TRIGGER IF EXISTS trg_validate_turma_noturna ON public.turmas;
CREATE TRIGGER trg_validate_turma_noturna
BEFORE INSERT OR UPDATE ON public.turmas
FOR EACH ROW EXECUTE FUNCTION public.validate_turma_noturna();

DROP TRIGGER IF EXISTS trg_sync_turmas_curso_tecnico_nome ON public.cursos_tecnicos;
CREATE TRIGGER trg_sync_turmas_curso_tecnico_nome
AFTER UPDATE OF nome ON public.cursos_tecnicos
FOR EACH ROW EXECUTE FUNCTION public.sync_turmas_curso_tecnico_nome();

DROP TRIGGER IF EXISTS trg_validate_turma_disciplina_noturna ON public.turma_disciplinas;
CREATE TRIGGER trg_validate_turma_disciplina_noturna
BEFORE INSERT OR UPDATE ON public.turma_disciplinas
FOR EACH ROW EXECUTE FUNCTION public.validate_vinculo_disciplina_noturna();

DROP TRIGGER IF EXISTS trg_validate_professor_disciplina_noturna ON public.professor_turma_disciplina;
CREATE TRIGGER trg_validate_professor_disciplina_noturna
BEFORE INSERT OR UPDATE ON public.professor_turma_disciplina
FOR EACH ROW EXECUTE FUNCTION public.validate_vinculo_disciplina_noturna();

DROP TRIGGER IF EXISTS trg_validate_horario_disciplina_noturna ON public.horarios;
CREATE TRIGGER trg_validate_horario_disciplina_noturna
BEFORE INSERT OR UPDATE ON public.horarios
FOR EACH ROW EXECUTE FUNCTION public.validate_vinculo_disciplina_noturna();

DROP TRIGGER IF EXISTS trg_validate_atividade_disciplina_noturna ON public.atividades;
CREATE TRIGGER trg_validate_atividade_disciplina_noturna
BEFORE INSERT OR UPDATE ON public.atividades
FOR EACH ROW EXECUTE FUNCTION public.validate_vinculo_disciplina_noturna();

DROP TRIGGER IF EXISTS trg_validate_nota_disciplina_noturna ON public.notas;
CREATE TRIGGER trg_validate_nota_disciplina_noturna
BEFORE INSERT OR UPDATE ON public.notas
FOR EACH ROW EXECUTE FUNCTION public.validate_vinculo_disciplina_noturna();

DROP TRIGGER IF EXISTS trg_validate_curso_tecnico_horario ON public.curso_tecnico_horarios;
CREATE TRIGGER trg_validate_curso_tecnico_horario
BEFORE INSERT OR UPDATE ON public.curso_tecnico_horarios
FOR EACH ROW EXECUTE FUNCTION public.validate_horario_curso_tecnico_noturno();

ALTER TABLE public.cursos_tecnicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modulos_tecnicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curso_tecnico_horarios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cursos_tecnicos_select" ON public.cursos_tecnicos;
CREATE POLICY "cursos_tecnicos_select" ON public.cursos_tecnicos
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "cursos_tecnicos_insert" ON public.cursos_tecnicos;
CREATE POLICY "cursos_tecnicos_insert" ON public.cursos_tecnicos
  FOR INSERT TO authenticated WITH CHECK (public.is_secretaria());
DROP POLICY IF EXISTS "cursos_tecnicos_update" ON public.cursos_tecnicos;
CREATE POLICY "cursos_tecnicos_update" ON public.cursos_tecnicos
  FOR UPDATE TO authenticated USING (public.is_secretaria()) WITH CHECK (public.is_secretaria());
DROP POLICY IF EXISTS "cursos_tecnicos_delete" ON public.cursos_tecnicos;
CREATE POLICY "cursos_tecnicos_delete" ON public.cursos_tecnicos
  FOR DELETE TO authenticated USING (public.is_secretaria());

DROP POLICY IF EXISTS "modulos_tecnicos_select" ON public.modulos_tecnicos;
CREATE POLICY "modulos_tecnicos_select" ON public.modulos_tecnicos
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "modulos_tecnicos_insert" ON public.modulos_tecnicos;
CREATE POLICY "modulos_tecnicos_insert" ON public.modulos_tecnicos
  FOR INSERT TO authenticated WITH CHECK (public.is_secretaria());
DROP POLICY IF EXISTS "modulos_tecnicos_update" ON public.modulos_tecnicos;
CREATE POLICY "modulos_tecnicos_update" ON public.modulos_tecnicos
  FOR UPDATE TO authenticated USING (public.is_secretaria()) WITH CHECK (public.is_secretaria());
DROP POLICY IF EXISTS "modulos_tecnicos_delete" ON public.modulos_tecnicos;
CREATE POLICY "modulos_tecnicos_delete" ON public.modulos_tecnicos
  FOR DELETE TO authenticated USING (public.is_secretaria());

DROP POLICY IF EXISTS "curso_tecnico_horarios_select" ON public.curso_tecnico_horarios;
CREATE POLICY "curso_tecnico_horarios_select" ON public.curso_tecnico_horarios
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "curso_tecnico_horarios_insert" ON public.curso_tecnico_horarios;
CREATE POLICY "curso_tecnico_horarios_insert" ON public.curso_tecnico_horarios
  FOR INSERT TO authenticated WITH CHECK (public.is_secretaria());
DROP POLICY IF EXISTS "curso_tecnico_horarios_update" ON public.curso_tecnico_horarios;
CREATE POLICY "curso_tecnico_horarios_update" ON public.curso_tecnico_horarios
  FOR UPDATE TO authenticated USING (public.is_secretaria()) WITH CHECK (public.is_secretaria());
DROP POLICY IF EXISTS "curso_tecnico_horarios_delete" ON public.curso_tecnico_horarios;
CREATE POLICY "curso_tecnico_horarios_delete" ON public.curso_tecnico_horarios
  FOR DELETE TO authenticated USING (public.is_secretaria());

CREATE INDEX IF NOT EXISTS idx_turmas_turno_curso_tecnico
  ON public.turmas (turno, curso_tecnico_id);
CREATE INDEX IF NOT EXISTS idx_modulos_tecnicos_curso
  ON public.modulos_tecnicos (curso_tecnico_id, ordem);
CREATE INDEX IF NOT EXISTS idx_disciplinas_curso_tecnico
  ON public.disciplinas (curso_tecnico_id, modulo_tecnico_id);
CREATE INDEX IF NOT EXISTS idx_curso_tecnico_horarios_curso
  ON public.curso_tecnico_horarios (curso_tecnico_id, dia_semana, numero_aula);
