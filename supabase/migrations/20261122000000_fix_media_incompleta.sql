CREATE OR REPLACE FUNCTION public.compute_nota_media()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.nota_1 IS NULL OR NEW.nota_2 IS NULL OR NEW.nota_3 IS NULL THEN
    NEW.media := NULL;
  ELSE
    NEW.media :=
      (NEW.nota_1 + NEW.nota_2 + NEW.nota_3) / 3.0;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_compute_media ON public.notas;
CREATE TRIGGER trg_compute_media
BEFORE INSERT OR UPDATE ON public.notas
FOR EACH ROW
EXECUTE FUNCTION public.compute_nota_media();

UPDATE public.notas
SET media = NULL
WHERE nota_1 IS NULL
   OR nota_2 IS NULL
   OR nota_3 IS NULL;
