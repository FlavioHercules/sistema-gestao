UPDATE public.turmas
SET curso = CASE
  WHEN btrim(nome) ILIKE 'Agropecuária%' THEN 'Agropecuária'
  WHEN btrim(nome) ILIKE 'Edificações%' THEN 'Edificações'
  WHEN btrim(nome) ILIKE 'Informática%' OR btrim(nome) ILIKE 'Informatica%' THEN 'Informática'
  WHEN btrim(nome) ILIKE 'Nutrição%' THEN 'Nutrição'
  WHEN btrim(nome) ILIKE 'Segurança do Trabalho%' THEN 'Segurança do Trabalho'
END
WHERE nullif(btrim(curso), '') IS NULL
  AND (
    btrim(nome) ILIKE 'Agropecuária%'
    OR btrim(nome) ILIKE 'Edificações%'
    OR btrim(nome) ILIKE 'Informática%'
    OR btrim(nome) ILIKE 'Informatica%'
    OR btrim(nome) ILIKE 'Nutrição%'
    OR btrim(nome) ILIKE 'Segurança do Trabalho%'
  );

UPDATE public.disciplinas
SET curso = 'Informática'
WHERE lower(btrim(curso)) IN ('informatica', '3 informatica');
