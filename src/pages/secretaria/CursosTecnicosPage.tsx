import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BookOpen,
  Clock3,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";

import { AppLayout } from "../../components/layout/AppLayout";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { ErrorBanner, PageHeader } from "../../components/ui/Misc";
import { supabase } from "../../lib/supabase";
import { secretariaNavItems } from "../../lib/navigation";

interface CursoTecnico {
  id: string;
  nome: string;
  carga_horaria_total: number;
}

interface ModuloTecnico {
  id: string;
  curso_tecnico_id: string;
  nome: string;
  ordem: number;
}

interface DisciplinaTecnica {
  id: string;
  nome: string;
  curso_tecnico_id: string;
  modulo_tecnico_id: string;
  carga_horaria: number;
  aulas_semanais: number;
}

interface HorarioTecnico {
  id: string;
  dia_semana: string;
  numero_aula: number;
  hora_inicio: string;
  hora_fim: string;
}

const diasSemana = [
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none";

export function CursosTecnicosPage() {
  const [cursos, setCursos] = useState<CursoTecnico[]>([]);
  const [cursoId, setCursoId] = useState("");
  const [modulos, setModulos] = useState<ModuloTecnico[]>([]);
  const [disciplinas, setDisciplinas] = useState<DisciplinaTecnica[]>([]);
  const [horarios, setHorarios] = useState<HorarioTecnico[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [nomeCurso, setNomeCurso] = useState("");
  const [cargaHorariaTotal, setCargaHorariaTotal] = useState("");
  const [moduloNome, setModuloNome] = useState("");
  const [moduloOrdem, setModuloOrdem] = useState("1");
  const [editingModuleId, setEditingModuleId] = useState("");
  const [disciplinaNome, setDisciplinaNome] = useState("");
  const [disciplinaModuloId, setDisciplinaModuloId] = useState("");
  const [disciplinaCargaHoraria, setDisciplinaCargaHoraria] = useState("");
  const [disciplinaAulasSemanais, setDisciplinaAulasSemanais] = useState("");
  const [editingSubjectId, setEditingSubjectId] = useState("");
  const [diaSemana, setDiaSemana] = useState(diasSemana[0]);
  const [numeroAula, setNumeroAula] = useState("1");
  const [horaInicio, setHoraInicio] = useState("18:00");
  const [horaFim, setHoraFim] = useState("18:50");
  const [editingScheduleId, setEditingScheduleId] = useState("");

  const cursoSelecionado = cursos.find((curso) => curso.id === cursoId) ?? null;
  const totalDisciplinasHoras = useMemo(
    () => disciplinas.reduce((total, disciplina) => total + Number(disciplina.carga_horaria), 0),
    [disciplinas],
  );
  const totalDisciplinasAulasSemanais = useMemo(
    () => disciplinas.reduce((total, disciplina) => total + Number(disciplina.aulas_semanais), 0),
    [disciplinas],
  );
  const totalAulasSemanais = useMemo(
    () => horarios.length,
    [horarios],
  );

  async function loadCursos(preferredId?: string) {
    setLoading(true);
    setError("");

    try {
      const { data, error: queryError } = await supabase
        .from("cursos_tecnicos")
        .select("*")
        .order("nome");

      if (queryError) throw queryError;

      const lista = (data ?? []) as CursoTecnico[];
      setCursos(lista);
      setCursoId((current) => {
        const target = preferredId ?? current;
        return lista.some((curso) => curso.id === target)
          ? target
          : lista[0]?.id ?? "";
      });
    } catch (loadError) {
      console.log("Erro real ao consultar cursos_tecnicos:", loadError);
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar os cursos técnicos.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadCurriculum(id: string) {
    if (!id) {
      setModulos([]);
      setDisciplinas([]);
      setHorarios([]);
      return;
    }

    setError("");
    try {
      const [modulesResult, subjectsResult, scheduleResult] = await Promise.all([
        supabase
          .from("modulos_tecnicos")
          .select("*")
          .eq("curso_tecnico_id", id)
          .order("ordem"),
        supabase
          .from("disciplinas")
          .select("*")
          .eq("curso_tecnico_id", id)
          .order("nome"),
        supabase
          .from("curso_tecnico_horarios")
          .select("*")
          .eq("curso_tecnico_id", id)
          .order("dia_semana")
          .order("numero_aula"),
      ]);

      if (modulesResult.error) throw modulesResult.error;
      if (subjectsResult.error) throw subjectsResult.error;
      if (scheduleResult.error) throw scheduleResult.error;

      setModulos((modulesResult.data ?? []) as ModuloTecnico[]);
      setDisciplinas((subjectsResult.data ?? []) as DisciplinaTecnica[]);
      setHorarios((scheduleResult.data ?? []) as HorarioTecnico[]);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Não foi possível carregar a matriz do curso técnico.",
      );
    }
  }

  async function ensureSubjectsAreUnassigned(subjectIds: string[]) {
    if (subjectIds.length === 0) return;

    const [classLinks, teacherLinks, timetableLinks, activityLinks, gradeLinks] =
      await Promise.all([
      supabase
        .from("turma_disciplinas")
        .select("disciplina_id")
        .in("disciplina_id", subjectIds)
        .limit(1),
      supabase
        .from("professor_turma_disciplina")
        .select("disciplina_id")
        .in("disciplina_id", subjectIds)
        .limit(1),
      supabase
        .from("horarios")
        .select("disciplina_id")
        .in("disciplina_id", subjectIds)
        .limit(1),
      supabase
        .from("atividades")
        .select("disciplina_id")
        .in("disciplina_id", subjectIds)
        .limit(1),
      supabase
        .from("notas")
        .select("disciplina_id")
        .in("disciplina_id", subjectIds)
        .limit(1),
    ]);

    if (classLinks.error) throw classLinks.error;
    if (teacherLinks.error) throw teacherLinks.error;
    if (timetableLinks.error) throw timetableLinks.error;
    if (activityLinks.error) throw activityLinks.error;
    if (gradeLinks.error) throw gradeLinks.error;
    if (
      (classLinks.data?.length ?? 0) > 0
      || (teacherLinks.data?.length ?? 0) > 0
      || (timetableLinks.data?.length ?? 0) > 0
      || (activityLinks.data?.length ?? 0) > 0
      || (gradeLinks.data?.length ?? 0) > 0
    ) {
      throw new Error(
        "Não é possível excluir disciplinas que já aparecem em turmas, professores, horários, atividades ou notas.",
      );
    }
  }

  useEffect(() => {
    void loadCursos();
  }, []);

  useEffect(() => {
    void loadCurriculum(cursoId);
  }, [cursoId]);

  useEffect(() => {
    if (cursoSelecionado) {
      setNomeCurso(cursoSelecionado.nome);
      setCargaHorariaTotal(String(cursoSelecionado.carga_horaria_total));
    } else {
      setNomeCurso("");
      setCargaHorariaTotal("");
    }
  }, [cursoSelecionado]);

  async function handleSaveCourse(event: FormEvent) {
    event.preventDefault();
    if (saving) return;

    const total = Number(cargaHorariaTotal);
    if (!nomeCurso.trim() || !Number.isInteger(total) || total < 1) {
      setError("Informe o nome do curso e uma carga horária total válida.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (cursoId) {
        const { error: updateError } = await supabase
          .from("cursos_tecnicos")
          .update({ nome: nomeCurso.trim(), carga_horaria_total: total })
          .eq("id", cursoId);
        if (updateError) throw updateError;
        await loadCursos(cursoId);
      } else {
        const { data, error: insertError } = await supabase
          .from("cursos_tecnicos")
          .insert({ nome: nomeCurso.trim(), carga_horaria_total: total })
          .select("id")
          .single();
        if (insertError) throw insertError;
        await loadCursos(data.id);
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o curso.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCourse() {
    if (!cursoId || saving) return;
    if (!window.confirm("Excluir este curso técnico e toda a sua matriz curricular?")) return;

    setSaving(true);
    setError("");
    try {
      const { data: courseSubjects, error: subjectsError } = await supabase
        .from("disciplinas")
        .select("id")
        .eq("curso_tecnico_id", cursoId);
      if (subjectsError) throw subjectsError;
      await ensureSubjectsAreUnassigned(
        (courseSubjects ?? []).map((subject) => subject.id),
      );
      const { error: deleteError } = await supabase
        .from("cursos_tecnicos")
        .delete()
        .eq("id", cursoId);
      if (deleteError) throw deleteError;
      setCursoId("");
      setEditingScheduleId("");
      await loadCursos();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir o curso.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveModule(event: FormEvent) {
    event.preventDefault();
    if (!cursoId || saving) return;

    const ordem = Number(moduloOrdem);
    if (!moduloNome.trim() || !Number.isInteger(ordem) || ordem < 1) {
      setError("Informe o nome do módulo e uma ordem válida.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        curso_tecnico_id: cursoId,
        nome: moduloNome.trim(),
        ordem,
      };
      const result = editingModuleId
        ? await supabase.from("modulos_tecnicos").update(payload).eq("id", editingModuleId)
        : await supabase.from("modulos_tecnicos").insert(payload);
      if (result.error) throw result.error;
      setModuloNome("");
      setModuloOrdem(String(modulos.length + 1));
      setEditingModuleId("");
      await loadCurriculum(cursoId);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o módulo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteModule(module: ModuloTecnico) {
    if (saving || !window.confirm(`Excluir o módulo "${module.nome}" e suas disciplinas?`)) return;
    setSaving(true);
    setError("");
    try {
      const { data: moduleSubjects, error: subjectsError } = await supabase
        .from("disciplinas")
        .select("id")
        .eq("modulo_tecnico_id", module.id);
      if (subjectsError) throw subjectsError;
      await ensureSubjectsAreUnassigned(
        (moduleSubjects ?? []).map((subject) => subject.id),
      );
      const { error: deleteError } = await supabase
        .from("modulos_tecnicos")
        .delete()
        .eq("id", module.id);
      if (deleteError) throw deleteError;
      if (disciplinaModuloId === module.id) {
        setDisciplinaModuloId("");
        setEditingSubjectId("");
      }
      await loadCurriculum(cursoId);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir o módulo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveSubject(event: FormEvent) {
    event.preventDefault();
    if (!cursoId || saving) return;

    const hours = Number(disciplinaCargaHoraria);
    const weeklyLessons = Number(disciplinaAulasSemanais);
    if (
      !disciplinaNome.trim()
      || !disciplinaModuloId
      || !Number.isInteger(hours)
      || hours < 1
      || !Number.isInteger(weeklyLessons)
      || weeklyLessons < 1
    ) {
      setError("Informe nome, módulo, carga horária individual e aulas semanais válidas.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        nome: disciplinaNome.trim(),
        curso: cursoSelecionado?.nome ?? null,
        curso_tecnico_id: cursoId,
        modulo_tecnico_id: disciplinaModuloId,
        carga_horaria: hours,
        aulas_semanais: weeklyLessons,
      };
      const result = editingSubjectId
        ? await supabase.from("disciplinas").update(payload).eq("id", editingSubjectId)
        : await supabase.from("disciplinas").insert(payload);
      if (result.error) throw result.error;
      setDisciplinaNome("");
      setDisciplinaModuloId("");
      setDisciplinaCargaHoraria("");
      setDisciplinaAulasSemanais("");
      setEditingSubjectId("");
      await loadCurriculum(cursoId);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar a disciplina.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSubject(subject: DisciplinaTecnica) {
    if (saving || !window.confirm(`Excluir a disciplina "${subject.nome}" da matriz?`)) return;
    setSaving(true);
    setError("");
    try {
      await ensureSubjectsAreUnassigned([subject.id]);
      const { error: deleteError } = await supabase
        .from("disciplinas")
        .delete()
        .eq("id", subject.id);
      if (deleteError) throw deleteError;
      await loadCurriculum(cursoId);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir a disciplina.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSchedule(event: FormEvent) {
    event.preventDefault();
    if (!cursoId || saving) return;

    const lesson = Number(numeroAula);
    if (!Number.isInteger(lesson) || lesson < 1 || horaInicio >= horaFim) {
      setError("Informe uma aula semanal válida e um intervalo de horários válido.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        curso_tecnico_id: cursoId,
        dia_semana: diaSemana,
        numero_aula: lesson,
        hora_inicio: horaInicio,
        hora_fim: horaFim,
      };
      const result = editingScheduleId
        ? await supabase
            .from("curso_tecnico_horarios")
            .update(payload)
            .eq("id", editingScheduleId)
        : await supabase.from("curso_tecnico_horarios").insert(payload);
      if (result.error) throw result.error;
      setEditingScheduleId("");
      setNumeroAula(String(lesson + 1));
      await loadCurriculum(cursoId);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o horário.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSchedule(schedule: HorarioTecnico) {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const { error: deleteError } = await supabase
        .from("curso_tecnico_horarios")
        .delete()
        .eq("id", schedule.id);
      if (deleteError) throw deleteError;
      if (editingScheduleId === schedule.id) setEditingScheduleId("");
      await loadCurriculum(cursoId);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir o horário.");
    } finally {
      setSaving(false);
    }
  }

  function editModule(module: ModuloTecnico) {
    setEditingModuleId(module.id);
    setModuloNome(module.nome);
    setModuloOrdem(String(module.ordem));
  }

  function editSubject(subject: DisciplinaTecnica) {
    setEditingSubjectId(subject.id);
    setDisciplinaNome(subject.nome);
    setDisciplinaModuloId(subject.modulo_tecnico_id);
    setDisciplinaCargaHoraria(String(subject.carga_horaria));
    setDisciplinaAulasSemanais(String(subject.aulas_semanais));
  }

  function editSchedule(schedule: HorarioTecnico) {
    setEditingScheduleId(schedule.id);
    setDiaSemana(schedule.dia_semana);
    setNumeroAula(String(schedule.numero_aula));
    setHoraInicio(schedule.hora_inicio.slice(0, 5));
    setHoraFim(schedule.hora_fim.slice(0, 5));
  }

  return (
    <AppLayout navItems={secretariaNavItems} brandLabel="EduGrade" brandSub="Secretaria">
      <PageHeader
        title="Matriz dos Cursos Técnicos"
        description="Configure cursos, módulos, disciplinas, cargas horárias e aulas semanais do turno noturno."
        action={
          <Button
            onClick={() => {
              setCursoId("");
              setNomeCurso("");
              setCargaHorariaTotal("");
              setEditingModuleId("");
              setModuloNome("");
              setModuloOrdem("1");
              setEditingSubjectId("");
              setDisciplinaNome("");
              setDisciplinaModuloId("");
              setDisciplinaCargaHoraria("");
              setDisciplinaAulasSemanais("");
              setEditingScheduleId("");
            }}
          >
            <Plus size={16} />
            Novo Curso Técnico
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorBanner message={error} /></div>}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="animate-spin" size={24} />
        </div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Curso técnico noturno</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <div>
                  <label className="mb-2 block text-sm text-slate-300" htmlFor="curso-tecnico-select">
                    Curso cadastrado
                  </label>
                  <select
                    id="curso-tecnico-select"
                    className={inputClass}
                    value={cursoId}
                    onChange={(event) => {
                      setCursoId(event.target.value);
                      setEditingModuleId("");
                      setModuloNome("");
                      setModuloOrdem("1");
                      setEditingSubjectId("");
                      setDisciplinaNome("");
                      setDisciplinaModuloId("");
                      setDisciplinaCargaHoraria("");
                      setDisciplinaAulasSemanais("");
                      setEditingScheduleId("");
                    }}
                  >
                    <option value="">Novo curso</option>
                    {cursos.map((curso) => (
                      <option key={curso.id} value={curso.id}>{curso.nome}</option>
                    ))}
                  </select>
                </div>
                <form onSubmit={handleSaveCourse} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end">
                  <label className="block text-sm text-slate-300">
                    Nome do curso
                    <input className={`${inputClass} mt-2`} value={nomeCurso} onChange={(event) => setNomeCurso(event.target.value)} required />
                  </label>
                  <label className="block text-sm text-slate-300">
                    Carga horária total (h)
                    <input className={`${inputClass} mt-2`} type="number" min="1" step="1" value={cargaHorariaTotal} onChange={(event) => setCargaHorariaTotal(event.target.value)} required />
                  </label>
                  <div className="flex gap-2">
                    <Button type="submit" disabled={saving}>
                      {saving ? <Loader2 className="animate-spin" size={16} /> : cursoId ? "Salvar curso" : "Cadastrar"}
                    </Button>
                    {cursoId && (
                      <Button type="button" variant="danger" disabled={saving} onClick={() => void handleDeleteCourse()} title="Excluir curso técnico">
                        <Trash2 size={16} />
                      </Button>
                    )}
                  </div>
                </form>
              </div>
              {cursoSelecionado && (
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <p className="text-xs text-slate-400">Carga horária do curso</p>
                    <p className="mt-1 font-semibold text-white">{cursoSelecionado.carga_horaria_total} h</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <p className="text-xs text-slate-400">Carga horária distribuída</p>
                    <p className="mt-1 font-semibold text-white">{totalDisciplinasHoras} h</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <p className="text-xs text-slate-400">Aulas semanais da matriz</p>
                    <p className="mt-1 font-semibold text-white">{totalDisciplinasAulasSemanais}</p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <p className="text-xs text-slate-400">Horários semanais definidos</p>
                    <p className="mt-1 font-semibold text-white">{totalAulasSemanais}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {cursoId && (
            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Módulos</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleSaveModule} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_110px_auto] sm:items-end">
                    <label className="block text-sm text-slate-300">
                      Nome do módulo
                      <input className={`${inputClass} mt-2`} value={moduloNome} onChange={(event) => setModuloNome(event.target.value)} placeholder="Ex.: Fundamentos" required />
                    </label>
                    <label className="block text-sm text-slate-300">
                      Ordem
                      <input className={`${inputClass} mt-2`} type="number" min="1" value={moduloOrdem} onChange={(event) => setModuloOrdem(event.target.value)} required />
                    </label>
                    <Button type="submit" disabled={saving}><Plus size={16} />{editingModuleId ? "Atualizar" : "Adicionar"}</Button>
                  </form>
                  <div className="divide-y divide-slate-800">
                    {modulos.map((module) => (
                      <div key={module.id} className="flex items-center justify-between gap-3 py-3">
                        <p className="text-sm text-slate-200"><span className="mr-2 text-slate-500">Módulo {module.ordem}</span>{module.nome}</p>
                        <div className="flex gap-1">
                          <Button variant="ghost" onClick={() => editModule(module)}>Editar</Button>
                          <Button variant="ghost" onClick={() => void handleDeleteModule(module)} title="Excluir módulo"><Trash2 size={15} /></Button>
                        </div>
                      </div>
                    ))}
                    {modulos.length === 0 && <p className="py-4 text-sm text-slate-500">Cadastre os módulos que compõem este curso.</p>}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Disciplinas da matriz</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleSaveSubject} className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm text-slate-300 sm:col-span-2">
                      Nome da disciplina
                      <input className={`${inputClass} mt-2`} value={disciplinaNome} onChange={(event) => setDisciplinaNome(event.target.value)} placeholder="Ex.: Programação de Sistemas" required />
                    </label>
                    <label className="block text-sm text-slate-300 sm:col-span-2">
                      Módulo
                      <select className={`${inputClass} mt-2`} value={disciplinaModuloId} onChange={(event) => setDisciplinaModuloId(event.target.value)} required>
                        <option value="">Selecione o módulo</option>
                        {modulos.map((module) => <option key={module.id} value={module.id}>Módulo {module.ordem} — {module.nome}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm text-slate-300">
                      Carga horária (h)
                      <input className={`${inputClass} mt-2`} type="number" min="1" step="1" value={disciplinaCargaHoraria} onChange={(event) => setDisciplinaCargaHoraria(event.target.value)} required />
                    </label>
                    <label className="block text-sm text-slate-300">
                      Aulas semanais
                      <input className={`${inputClass} mt-2`} type="number" min="1" step="1" value={disciplinaAulasSemanais} onChange={(event) => setDisciplinaAulasSemanais(event.target.value)} required />
                    </label>
                    <div className="sm:col-span-2">
                      <Button type="submit" disabled={saving || modulos.length === 0}>
                        <Plus size={16} />{editingSubjectId ? "Atualizar disciplina" : "Adicionar disciplina"}
                      </Button>
                    </div>
                  </form>
                  <div className="divide-y divide-slate-800">
                    {disciplinas.map((subject) => {
                      const module = modulos.find((item) => item.id === subject.modulo_tecnico_id);
                      return (
                        <div key={subject.id} className="flex items-center justify-between gap-3 py-3">
                          <div>
                            <p className="text-sm font-medium text-slate-200">{subject.nome}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {module?.nome ?? "Módulo"} · {subject.carga_horaria} h · {subject.aulas_semanais} aula(s)/semana
                            </p>
                          </div>
                          <div className="flex gap-1">
                            <Button variant="ghost" onClick={() => editSubject(subject)}>Editar</Button>
                            <Button variant="ghost" onClick={() => void handleDeleteSubject(subject)} title="Excluir disciplina"><Trash2 size={15} /></Button>
                          </div>
                        </div>
                      );
                    })}
                    {disciplinas.length === 0 && <p className="py-4 text-sm text-slate-500">Adicione disciplinas e suas cargas horárias individuais.</p>}
                  </div>
                </CardContent>
              </Card>

              <Card className="xl:col-span-2">
                <CardHeader>
                  <CardTitle><span className="inline-flex items-center gap-2"><Clock3 size={18} />Horários do curso e aulas semanais</span></CardTitle>
                </CardHeader>
                <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
                  <form onSubmit={handleAddSchedule} className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm text-slate-300">
                      Dia da semana
                      <select className={`${inputClass} mt-2`} value={diaSemana} onChange={(event) => setDiaSemana(event.target.value)}>
                        {diasSemana.map((day) => <option key={day} value={day}>{day}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm text-slate-300">
                      Número da aula
                      <input className={`${inputClass} mt-2`} type="number" min="1" value={numeroAula} onChange={(event) => setNumeroAula(event.target.value)} required />
                    </label>
                    <label className="block text-sm text-slate-300">
                      Início
                      <input className={`${inputClass} mt-2`} type="time" value={horaInicio} onChange={(event) => setHoraInicio(event.target.value)} required />
                    </label>
                    <label className="block text-sm text-slate-300">
                      Fim
                      <input className={`${inputClass} mt-2`} type="time" value={horaFim} onChange={(event) => setHoraFim(event.target.value)} required />
                    </label>
                    <div className="sm:col-span-2">
                      <Button type="submit" disabled={saving}>
                        <Plus size={16} />{editingScheduleId ? "Salvar horário" : "Adicionar aula semanal"}
                      </Button>
                    </div>
                  </form>
                  <div className="divide-y divide-slate-800">
                    {horarios.map((slot) => (
                      <div key={slot.id} className="flex items-center justify-between gap-3 py-3">
                        <p className="text-sm text-slate-200">
                          <span className="inline-flex items-center gap-2"><BookOpen size={15} className="text-sky-400" />{slot.dia_semana} · Aula {slot.numero_aula}</span>
                          <span className="ml-3 text-slate-400">{slot.hora_inicio.slice(0, 5)}–{slot.hora_fim.slice(0, 5)}</span>
                        </p>
                        <div className="flex gap-1">
                          <Button variant="ghost" onClick={() => editSchedule(slot)}>Editar</Button>
                          <Button variant="ghost" onClick={() => void handleDeleteSchedule(slot)} title="Excluir horário"><Trash2 size={15} /></Button>
                        </div>
                      </div>
                    ))}
                    {horarios.length === 0 && <p className="py-4 text-sm text-slate-500">Nenhum horário semanal configurado para este curso.</p>}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
