import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  GraduationCap,
  Loader2,
  Users,
  BookOpen,
  Filter,
  UserCheck,
  Shield,
  CalendarDays,
  BellRing,
  ClipboardList,
} from "lucide-react";

import { supabase } from "../../lib/supabase";
import type { Turma } from "../../lib/supabase";
import {
  LIMITE_MAX_FALTAS,
  calculateMedia,
} from "../../lib/school";

import { AppLayout } from "../../components/layout/AppLayout";
import { Button } from "../../components/ui/Button";
import { Card, CardContent } from "../../components/ui/Card";
import { Modal } from "../../components/ui/Modal";
import { Input } from "../../components/ui/Input";
import { DataTable } from "../../components/ui/DataTable";
import { SearchInput } from "../../components/ui/SearchInput";
import { PageHeader, ErrorBanner } from "../../components/ui/Misc";
import { coordenacaoNavItems } from "../../lib/navigation";

/* =========================================================
   CONSTANTES
========================================================= */

const CURSOS = [
  "Agropecuária",
  "Nutrição",
  "Segurança do Trabalho",
  "Edificações",
  "Informática",
];

const ANOS_SERIES = [
  "1º Ano",
  "2º Ano",
  "3º Ano",
 
  
];

/* =========================================================
   TIPOS
========================================================= */

type TurmaComTotal = Turma & {
  aluno_count?: number;
  professor_count?: number;
  curso?: string | null;
  ano?: string | null;
  turno?: "matutino" | "vespertino" | "noturno";
  nivel_ensino?: "medio" | "medio_integrado" | "tecnico";
  curso_tecnico_id?: string | null;
};

type CursoTecnico = {
  id: string;
  nome: string;
};

/* =========================================================
   COMPONENTE
========================================================= */

export function CoordenacaoTurmasPage() {
  /* -------------------------------------------------------
     Dados
  ------------------------------------------------------- */

  const [turmas, setTurmas] = useState<TurmaComTotal[]>([]);
  const [cursosTecnicos, setCursosTecnicos] = useState<CursoTecnico[]>([]);
  const [loading, setLoading] = useState(true);

  /* -------------------------------------------------------
     Pesquisa e filtros
  ------------------------------------------------------- */

  const [search, setSearch] = useState("");
  const [selectedCurso, setSelectedCurso] = useState("TODOS");
  const [selectedAno, setSelectedAno] = useState("TODOS");

  /* -------------------------------------------------------
     Modal de formulário
  ------------------------------------------------------- */

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Turma | null>(null);

  /* -------------------------------------------------------
     Formulário
  ------------------------------------------------------- */

  const [nomeTurma, setNomeTurma] = useState("");
  const [curso, setCurso] = useState(CURSOS[0]);
  const [anoSerie, setAnoSerie] = useState(ANOS_SERIES[0]);
  const [turno, setTurno] = useState<
    "matutino" | "vespertino" | "noturno"
  >("matutino");
  const [nivelEnsino, setNivelEnsino] = useState<
    "medio" | "medio_integrado" | "tecnico"
  >("medio_integrado");
  const [cursoTecnicoId, setCursoTecnicoId] = useState("");

  const [anoLetivo, setAnoLetivo] = useState(
    new Date().getFullYear().toString()
  );

  /* -------------------------------------------------------
     Estados de operação
  ------------------------------------------------------- */

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  /* -------------------------------------------------------
     Exclusão
  ------------------------------------------------------- */

  const [deleteTarget, setDeleteTarget] =
    useState<Turma | null>(null);

  const [deleting, setDeleting] = useState(false);
  const [promotingId, setPromotingId] =
    useState<string | null>(null);

  /* =======================================================
     CARREGAR TURMAS
  ======================================================= */

  async function loadTurmas() {
    setLoading(true);
    setError("");

    try {
      const [turmasResult, cursosResult] = await Promise.all([
        supabase
          .from("turmas")
          .select("*")
          .order("nome", { ascending: true }),
        supabase
          .from("cursos_tecnicos")
          .select("id,nome")
          .order("nome"),
      ]);

      if (turmasResult.error) throw turmasResult.error;

      setTurmas(turmasResult.data ?? []);
      if (cursosResult.error) {
        console.error(
          "Erro ao carregar cursos técnicos:",
          cursosResult.error
        );
        setCursosTecnicos([]);
        setError(
          "As turmas foram carregadas, mas não foi possível carregar os cursos técnicos. Verifique se as migrações de cursos técnicos foram aplicadas."
        );
      } else {
        setCursosTecnicos(
          (cursosResult.data ?? []) as CursoTecnico[]
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar as turmas."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTurmas();
  }, []);

  /* =======================================================
     ABRIR MODAL DE CRIAÇÃO
  ======================================================= */

  function openCreateModal() {
    setEditing(null);

    setNomeTurma("");
    setCurso(CURSOS[0]);
    setAnoSerie(ANOS_SERIES[0]);
    setTurno("matutino");
    setNivelEnsino("medio_integrado");
    setCursoTecnicoId("");

    setAnoLetivo(
      new Date().getFullYear().toString()
    );

    setError("");
    setModalOpen(true);
  }

  /* =======================================================
     ABRIR MODAL DE EDIÇÃO
  ======================================================= */

  function openEditModal(turma: TurmaComTotal) {
    setEditing(turma);

    setNomeTurma(turma.nome);

    setCurso(
      turma.curso || CURSOS[0]
    );

    setAnoSerie(
      turma.ano || ANOS_SERIES[0]
    );

    setTurno(turma.turno ?? "matutino");
    setNivelEnsino(turma.nivel_ensino ?? "medio_integrado");
    setCursoTecnicoId(turma.curso_tecnico_id ?? "");

    setAnoLetivo(
      turma.ano_letivo?.toString() ||
        new Date().getFullYear().toString()
    );

    setError("");
    setModalOpen(true);
  }

  /* =======================================================
     SALVAR TURMA
  ======================================================= */

  async function handleSaveTurma(
    e: FormEvent
  ) {
    e.preventDefault();

    if (saving) {
      return;
    }

    const nomeLimpo = nomeTurma.trim();

    if (!nomeLimpo) {
      setError("Informe o nome da turma.");
      return;
    }

    const cursoTecnicoSelecionado = cursosTecnicos.find(
      (item) => item.id === cursoTecnicoId
    );

    if (turno === "noturno" && !cursoTecnicoSelecionado) {
      setError("Cadastre ou selecione um curso técnico para o turno noturno.");
      return;
    }

    const anoLetivoNumero = Number(anoLetivo);

    if (
      !anoLetivo ||
      !Number.isInteger(anoLetivoNumero) ||
      anoLetivoNumero < 2020 ||
      anoLetivoNumero > 2100
    ) {
      setError(
        "Informe um ano letivo válido."
      );
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        nome: nomeLimpo,
        curso:
          turno === "noturno"
            ? cursoTecnicoSelecionado?.nome
            : curso,
        ano: turno === "noturno" ? null : anoSerie,
        ano_letivo: anoLetivoNumero,
        turno,
        nivel_ensino: turno === "noturno" ? "tecnico" : nivelEnsino,
        curso_tecnico_id:
          turno === "noturno" ? cursoTecnicoSelecionado?.id : null,
      };

      if (editing) {
        const { error: err } = await supabase
          .from("turmas")
          .update(payload)
          .eq("id", editing.id);

        if (err) {
          throw err;
        }
      } else {
        const { error: err } = await supabase
          .from("turmas")
          .insert(payload);

        if (err) {
          throw err;
        }
      }

      setModalOpen(false);

      await loadTurmas();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao salvar a turma."
      );
    } finally {
      setSaving(false);
    }
  }

  /* =======================================================
     EXCLUIR TURMA
  ======================================================= */

  async function handlePromoverAprovados(
    turma: TurmaComTotal
  ) {
    if (
      promotingId ||
      !window.confirm(
        `Promover somente os alunos aprovados da turma "${turma.nome}" para o ano seguinte?`
      )
    ) {
      return;
    }

    setPromotingId(turma.id);
    setError("");

    try {
      const { data: alunos, error: alunosError } =
        await supabase
          .from("alunos")
          .select("id")
          .eq("turma_id", turma.id);

      if (alunosError) throw alunosError;

      const { data: notas, error: notasError } =
        await supabase
          .from("notas")
          .select(
            "aluno_id,disciplina_id,nota_1,nota_2,nota_3,faltas"
          )
          .eq("turma_id", turma.id);

      if (notasError) throw notasError;

      const notasPorAluno = new Map<
        string,
        Array<{
          disciplina_id: string | null;
          nota_1: number | null;
          nota_2: number | null;
          nota_3: number | null;
          faltas: number | null;
        }>
      >();

      for (const nota of notas ?? []) {
        const atual =
          notasPorAluno.get(nota.aluno_id) ?? [];
        atual.push(nota);
        notasPorAluno.set(nota.aluno_id, atual);
      }

      const aprovados: string[] = [];

      for (const aluno of alunos ?? []) {
        const notasAluno =
          notasPorAluno.get(aluno.id) ?? [];

        if (notasAluno.length === 0) continue;

        const mediasPorDisciplina: number[] = [];
        let faltasTotal = 0;
        let incompleta = false;

        for (const nota of notasAluno) {
          const media = calculateMedia([
            nota.nota_1,
            nota.nota_2,
            nota.nota_3,
          ]);

          if (media === null) {
            incompleta = true;
            break;
          }

          mediasPorDisciplina.push(media);
          faltasTotal += Number(nota.faltas ?? 0);
        }

        if (incompleta) continue;

        const mediaGeral =
          mediasPorDisciplina.reduce(
            (total, media) => total + media,
            0
          ) / mediasPorDisciplina.length;

        if (
          mediaGeral >= 7 &&
          faltasTotal <= LIMITE_MAX_FALTAS
        ) {
          aprovados.push(aluno.id);
        }
      }

      if (aprovados.length === 0) {
        setError(
          "Nenhum aluno aprovado foi encontrado para esta turma."
        );
        return;
      }

      const anoAtual =
        turma.ano_letivo ||
        new Date().getFullYear();
      const proximoAnoLetivo = anoAtual + 1;
      let turmaDestinoId: string | null = null;

      const indiceSerie = ANOS_SERIES.indexOf(
        turma.ano || ""
      );

      if (
        indiceSerie >= 0 &&
        indiceSerie < ANOS_SERIES.length - 1
      ) {
        const proximaSerie =
          ANOS_SERIES[indiceSerie + 1];

        const { data: turmaDestino, error: destinoError } =
          await supabase
            .from("turmas")
            .select("id")
            .eq("curso", turma.curso)
            .eq("ano", proximaSerie)
            .eq("ano_letivo", proximoAnoLetivo)
            .maybeSingle();

        if (destinoError) throw destinoError;

        if (!turmaDestino) {
          throw new Error(
            `Não existe a turma "${proximaSerie}" de "${turma.curso}" no ano letivo ${proximoAnoLetivo}. Cadastre-a antes de promover.`
          );
        }

        turmaDestinoId = turmaDestino.id;
      } else if (indiceSerie === -1) {
        throw new Error(
          "A série desta turma não foi reconhecida. Edite-a para 1º, 2º ou 3º Ano."
        );
      }

      const { error: promocaoError } =
        await supabase
          .from("alunos")
          .update({
            turma_id: turmaDestinoId,
          })
          .in("id", aprovados);

      if (promocaoError) throw promocaoError;

      const { error: turmaError } =
        await supabase
          .from("turmas")
          .update({
            ano_letivo: proximoAnoLetivo,
          })
          .eq("id", turma.id);

      if (turmaError) throw turmaError;

      await loadTurmas();
      setError(
        `${aprovados.length} aluno(s) aprovado(s) foi(foram) promovido(s) com sucesso.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível promover os alunos."
      );
    } finally {
      setPromotingId(null);
    }
  }

  async function handleDeleteTurma() {
    if (!deleteTarget || deleting) {
      return;
    }

    setDeleting(true);
    setError("");

    try {
      const { error: err } = await supabase
        .from("turmas")
        .delete()
        .eq("id", deleteTarget.id);

      if (err) {
        throw err;
      }

      setDeleteTarget(null);

      await loadTurmas();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao excluir a turma."
      );
    } finally {
      setDeleting(false);
    }
  }

  /* =======================================================
     FILTRAGEM
  ======================================================= */

  const filteredTurmas = useMemo(() => {
    const termo = search
      .trim()
      .toLowerCase();

    return turmas.filter((turma) => {
      const nome = (
        turma.nome || ""
      ).toLowerCase();

      const cursoTurma = (
        turma.curso || ""
      ).toLowerCase();

      const anoTurma = (
        turma.ano || ""
      ).toLowerCase();

      const matchesText =
        !termo ||
        nome.includes(termo) ||
        cursoTurma.includes(termo) ||
        anoTurma.includes(termo);

      const matchesCurso =
        selectedCurso === "TODOS" ||
        turma.curso === selectedCurso;

      const matchesAno =
        selectedAno === "TODOS" ||
        turma.ano === selectedAno;

      return (
        matchesText &&
        matchesCurso &&
        matchesAno
      );
    });
  }, [
    turmas,
    search,
    selectedCurso,
    selectedAno,
  ]);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <AppLayout
      navItems={coordenacaoNavItems}
      brandLabel="EduGrade"
      brandSub="Coordenação"
    >
      <PageHeader
        title="Gestão de Turmas"
        description="Cadastre e organize as turmas da instituição por curso e ano."
        action={
          <Button
            onClick={openCreateModal}
          >
            <Plus size={16} />
            Nova Turma
          </Button>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card>
        <CardContent className="pt-6">

          {/* =================================================
              FILTROS
          ================================================= */}

          <div className="mb-6 space-y-3 rounded-xl border border-slate-800/80 bg-slate-900/40 p-4">

            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Filter
                size={14}
                className="text-sky-400"
              />

              <span>
                Filtrar Turmas
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

              <SearchInput
                value={search}
                onChange={(e) =>
                  setSearch(e.target.value)
                }
                placeholder="Buscar por nome, curso ou série..."
              />

              <select
                value={selectedCurso}
                onChange={(e) =>
                  setSelectedCurso(
                    e.target.value
                  )
                }
                className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs text-slate-300 focus:border-sky-500 focus:outline-none"
              >
                <option value="TODOS">
                  Todos os Cursos
                </option>

                {CURSOS.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>

              <select
                value={selectedAno}
                onChange={(e) =>
                  setSelectedAno(
                    e.target.value
                  )
                }
                className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs text-slate-300 focus:border-sky-500 focus:outline-none"
              >
                <option value="TODOS">
                  Todos os Anos/Séries
                </option>

                {ANOS_SERIES.map((item) => (
                  <option
                    key={item}
                    value={item}
                  >
                    {item}
                  </option>
                ))}
              </select>

            </div>
          </div>

          {/* =================================================
              TABELA
          ================================================= */}

          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-500">
              <Loader2
                className="animate-spin"
                size={24}
              />
            </div>
          ) : (
            <DataTable
              columns={[
                {
                  key: "nome",
                  header: "Nome da Turma",

                  render: (turma) => (
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/10 text-sky-400">
                        <GraduationCap
                          size={18}
                        />
                      </div>

                      <div>
                        <p className="font-semibold !text-[#111111] !opacity-100">
                          {turma.nome}
                        </p>

                        <p className="text-xs text-slate-500">
                          Turma escolar
                        </p>
                      </div>
                    </div>
                  ),
                },

                {
                  key: "curso",
                  header: "Curso",

                  render: (turma) => (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/20 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-400">
                      <BookOpen size={12} />

                      {turma.curso ||
                        "Não definido"}
                    </span>
                  ),
                },

                {
                  key: "ano",
                  header: "Série / Módulo",

                  render: (turma) => (
                    <span className="text-xs text-slate-300">
                      {turma.turno === "noturno"
                        ? "Matriz técnica"
                        : turma.ano || "-"}
                    </span>
                  ),
                },

                {
                  key: "turno",
                  header: "Turno",
                  render: (turma) => (
                    <span className="text-xs capitalize text-slate-300">
                      {turma.turno || "matutino"}
                    </span>
                  ),
                },

                {
                  key: "ano_letivo",
                  header: "Ano Letivo",

                  render: (turma) => (
                    <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300">
                      {turma.ano_letivo}
                    </span>
                  ),
                },

                {
                  key: "alunos",
                  header: "Alunos",

                  render: (turma) => (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <Users size={14} />

                      {turma.aluno_count ??
                        0}
                    </div>
                  ),
                },

                {
                  key: "professores",
                  header: "Professores",

                  render: (turma) => (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <UserCheck
                        size={14}
                      />

                      {turma.professor_count ??
                        0}
                    </div>
                  ),
                },

                {
                  key: "actions",
                  header: "",
                  className: "text-right",

                  render: (turma) => (
                    <div className="flex items-center justify-end gap-1">

                      {turma.turno !== "noturno" && <button
                        type="button"
                        onClick={() =>
                          void handlePromoverAprovados(
                            turma
                          )
                        }
                        disabled={
                          promotingId === turma.id
                        }
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Promover alunos aprovados"
                      >
                        {promotingId === turma.id ? (
                          <Loader2
                            size={15}
                            className="animate-spin"
                          />
                        ) : (
                          <UserCheck
                            size={15}
                          />
                        )}
                      </button>
                      }

                      <button
                        type="button"
                        onClick={() =>
                          openEditModal(
                            turma
                          )
                        }
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-300"
                        title="Editar turma"
                      >
                        <Pencil
                          size={15}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget(
                            turma
                          )
                        }
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300"
                        title="Excluir turma"
                      >
                        <Trash2
                          size={15}
                        />
                      </button>

                    </div>
                  ),
                },
              ]}
              data={filteredTurmas}
              rowKey={(turma) =>
                turma.id
              }
              emptyMessage="Nenhuma turma cadastrada ou encontrada para esses filtros."
            />
          )}

        </CardContent>
      </Card>

      {/* =====================================================
          MODAL CRIAR / EDITAR
      ===================================================== */}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) {
            setModalOpen(false);
          }
        }}
        title={
          editing
            ? "Editar Turma"
            : "Cadastrar Nova Turma"
        }
        description={
          turno === "noturno"
            ? "Cadastre uma turma exclusivamente vinculada a um curso técnico noturno."
            : "Defina a turma, selecione o curso e a série correspondente."
        }
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() =>
                setModalOpen(false)
              }
              disabled={saving}
            >
              Cancelar
            </Button>

            <Button
              type="submit"
              form="turma-form"
              disabled={saving}
            >
              {saving ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <>
                  <Plus size={16} />

                  {editing
                    ? "Salvar Alterações"
                    : "Salvar Turma"}
                </>
              )}
            </Button>
          </>
        }
      >
        <form
          id="turma-form"
          onSubmit={handleSaveTurma}
          className="space-y-4"
        >
          <Input
            label="Nome da Turma"
            labelClassName="!text-white"
            required
            value={nomeTurma}
            onChange={(e) =>
              setNomeTurma(
                e.target.value
              )
            }
            placeholder="Ex.: INFO-1A, AGRO-2B"
          />

          <div className="space-y-1">
            <label className="text-xs font-medium text-white" htmlFor="turma-turno">
              Turno
            </label>
            <select
              id="turma-turno"
              value={turno}
              onChange={(event) => {
                const nextTurno = event.target.value as typeof turno;
                setTurno(nextTurno);
                if (nextTurno === "noturno") {
                  setNivelEnsino("tecnico");
                  setCursoTecnicoId((current) => current || cursosTecnicos[0]?.id || "");
                } else {
                  setNivelEnsino((current) => current === "tecnico" ? "medio_integrado" : current);
                  setCursoTecnicoId("");
                }
              }}
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="matutino">Matutino</option>
              <option value="vespertino">Vespertino</option>
              <option value="noturno">Noturno — somente curso técnico</option>
            </select>
          </div>

          {turno === "noturno" ? (
            <div className="space-y-1">
              <label className="text-xs font-medium text-white" htmlFor="curso-tecnico">
                Curso técnico
              </label>
              <select
                id="curso-tecnico"
                required
                value={cursoTecnicoId}
                onChange={(event) => setCursoTecnicoId(event.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-sky-500 focus:outline-none"
              >
                <option value="">Selecione um curso técnico</option>
                {cursosTecnicos.map((item) => (
                  <option key={item.id} value={item.id}>{item.nome}</option>
                ))}
              </select>
              {cursosTecnicos.length === 0 && (
                <p className="text-xs text-amber-400">
                  Cadastre primeiro o curso e sua matriz na página “Matriz técnica noturna”.
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <label className="text-xs font-medium text-white" htmlFor="nivel-ensino">
                  Modalidade de ensino
                </label>
                <select
                  id="nivel-ensino"
                  value={nivelEnsino}
                  onChange={(event) => setNivelEnsino(event.target.value as typeof nivelEnsino)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="medio">Ensino Médio</option>
                  <option value="medio_integrado">Ensino Médio Integrado</option>
                  <option value="tecnico">Curso Técnico</option>
                </select>
              </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-white">
              Curso
            </label>

            <select
              value={curso}
              onChange={(e) =>
                setCurso(
                  e.target.value
                )
              }
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              {CURSOS.map((item) => (
                <option
                  key={item}
                  value={item}
                >
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

            <div className="space-y-1">
              <label className="text-xs font-medium text-white">
                Série / Ano
              </label>

              <select
                value={anoSerie}
                onChange={(e) =>
                  setAnoSerie(
                    e.target.value
                  )
                }
                className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200 focus:border-sky-500 focus:outline-none"
              >
                {ANOS_SERIES.map(
                  (item) => (
                    <option
                      key={item}
                      value={item}
                    >
                      {item}
                    </option>
                  )
                )}
              </select>
            </div>

            <Input
              label="Ano Letivo"
              labelClassName="!text-white"
              type="number"
              required
              min={2020}
              max={2100}
              value={anoLetivo}
              onChange={(e) =>
                setAnoLetivo(
                  e.target.value
                )
              }
              placeholder="2026"
            />

          </div>
            </>
          )}
        </form>
      </Modal>

      {/* =====================================================
          MODAL EXCLUSÃO
      ===================================================== */}

      <Modal
        open={!!deleteTarget}
        onClose={() => {
          if (!deleting) {
            setDeleteTarget(null);
          }
        }}
        title="Excluir Turma"
        description="Tem certeza que deseja remover esta turma?"
        size="sm"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() =>
                setDeleteTarget(null)
              }
              disabled={deleting}
            >
              Cancelar
            </Button>

            <Button
              variant="danger"
              onClick={
                handleDeleteTurma
              }
              disabled={deleting}
            >
              {deleting ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <>
                  <Trash2 size={16} />
                  Excluir Turma
                </>
              )}
            </Button>
          </>
        }
      >
        <div className="space-y-3">

          <p className="text-sm text-slate-300">
            Você está prestes a excluir
            a turma{" "}
            <strong className="text-white">
              {deleteTarget?.nome}
            </strong>
            .
          </p>

          <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3">
            <p className="text-xs leading-relaxed text-rose-300">
              Os vínculos de alunos,
              disciplinas e outros
              registros relacionados
              poderão ser afetados,
              dependendo das regras
              configuradas no banco de
              dados.
            </p>
          </div>

        </div>
      </Modal>
    </AppLayout>
  );
}