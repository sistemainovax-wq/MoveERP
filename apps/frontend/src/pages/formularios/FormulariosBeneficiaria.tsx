import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { formulariosApi } from '@/services/apiService';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FeedbackBanner } from '@/components/ui/feedback-banner';
import { useAuth } from '@/hooks/useAuth';
import dayjs from 'dayjs';

type Row = {
  id: number;
  tipo: string;
  beneficiaria_id: number;
  created_at?: string;
  created_by?: number;
  created_by_name?: string | null;
  status?: string;
  observacoes?: string | null;
  categoria?: string | null;
  origem?: string | null;
  termo_categoria?: string | null;
  versao_texto?: string | null;
  decisao?: string | null;
  base_legal?: string | null;
  evidencia?: string | null;
  dados?: any;
};

type FormStats = {
  total: number;
  concluidos: number;
  pendentes: number;
  aprovados: number;
  statusFilters: Record<string, number>;
};

const FORM_TYPE_CONFIG: Record<
  string,
  {
    label: string;
    openPath?: (beneficiariaId: number, row: Row) => string;
  }
> = {
  anamnese: {
    label: 'Anamnese Social',
    openPath: (beneficiariaId) => `#/beneficiarias/${beneficiariaId}/formularios/anamnese-social`,
  },
  anamnese_social: {
    label: 'Anamnese Social (Novo)',
    openPath: (_beneficiariaId, row) =>
      `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`,
  },
  ficha_evolucao: {
    label: 'Ficha de Evolução',
    openPath: (beneficiariaId) => `#/beneficiarias/${beneficiariaId}/formularios/ficha-evolucao`,
  },
  termos_consentimento: {
    label: 'Termo de Consentimento',
    openPath: (beneficiariaId) => `#/beneficiarias/${beneficiariaId}/formularios/termos-consentimento`,
  },
  visao_holistica: {
    label: 'Visão Holística',
    openPath: (beneficiariaId) => `#/beneficiarias/${beneficiariaId}/formularios/visao-holistica`,
  },
  roda_vida: {
    label: 'Roda da Vida',
    openPath: (beneficiariaId) => `#/beneficiarias/${beneficiariaId}/formularios/roda-vida`,
  },
  plano_desenvolvimento: {
    label: 'Plano de Desenvolvimento',
    openPath: (_beneficiariaId, row) =>
      `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`,
  },
  plano_acao: {
    label: 'Plano de Ação Individual',
    openPath: (beneficiariaId) => `#/beneficiarias/${beneficiariaId}/formularios/plano-acao`,
  },
  triagem_inicial: {
    label: 'Triagem Inicial',
    openPath: (_beneficiariaId, row) =>
      `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`,
  },
  avaliacao_risco: {
    label: 'Avaliação de Risco',
    openPath: (_beneficiariaId, row) =>
      `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`,
  },
  acompanhamento_mensal: {
    label: 'Acompanhamento Mensal',
    openPath: (_beneficiariaId, row) =>
      `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`,
  },
  avaliacao_final: {
    label: 'Avaliação Final',
    openPath: (_beneficiariaId, row) =>
      `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`,
  },
};

const getTipoLabel = (tipo: string): string => {
  const config = FORM_TYPE_CONFIG[tipo];
  if (config) return config.label;
  return tipo
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const formatDateTime = (value?: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(parsed);
};

const getResponsavel = (row: Row): string => {
  if (row.created_by_name) return row.created_by_name;
  if (row.created_by) return `Usuário #${row.created_by}`;
  return 'Sistema';
};

const STATUS_OPTIONS = [
  { value: 'todos', label: 'Todos os status' },
  { value: 'completo', label: 'Completo' },
  { value: 'rascunho', label: 'Rascunho' },
  { value: 'aprovado', label: 'Aprovado' },
  { value: 'assinado', label: 'Assinado' },
  { value: 'revogado', label: 'Revogado' },
];

const formatStatusLabel = (value: string) => {
  const match = STATUS_OPTIONS.find((option) => option.value === value);
  if (match) return match.label;
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

const ORIGEM_OPTIONS = [
  { value: 'todas', label: 'Todas as origens' },
  { value: 'formularios', label: 'Formulários genéricos' },
  { value: 'anamnese_social', label: 'Anamnese Social' },
  { value: 'ficha_evolucao', label: 'Ficha de Evolução' },
  { value: 'termos_consentimento', label: 'Termos de Consentimento' },
  { value: 'visao_holistica', label: 'Visão Holística' },
];

export default function FormulariosBeneficiaria() {
  const { id } = useParams<{ id: string }>();
  const beneficiariaId = Number(id);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [tipo, setTipo] = useState<string>('todos');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [origemFilter, setOrigemFilter] = useState<string>('todas');
  const [inicio, setInicio] = useState<string>('');
  const [fim, setFim] = useState<string>('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalRegistros, setTotalRegistros] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [stats, setStats] = useState<FormStats>({
    total: 0,
    concluidos: 0,
    pendentes: 0,
    aprovados: 0,
    statusFilters: {},
  });

  const { user } = useAuth();
  const userId = (user as any)?.id ? String((user as any).id) : 'anon';
  const preferencesKey = beneficiariaId ? `forms:filters:${userId}:${beneficiariaId}` : null;
  const historyKey = `forms:search-history:${userId}`;

  const fetchFormularios = useCallback(
    async ({ targetPage = 1, append = false }: { targetPage?: number; append?: boolean } = {}) => {
      if (!beneficiariaId) return;
      try {
        setLoading(true);
        setRequestError(null);

        const params: Record<string, unknown> = {
          page: targetPage,
          limit: 25,
        };

        if (tipo !== 'todos') params.tipo = tipo;
        if (statusFilter !== 'todos') params.status = statusFilter;
        if (origemFilter !== 'todas') params.origem = origemFilter;
        if (inicio) params.inicio = inicio;
        if (fim) params.fim = fim;

        const resp = await formulariosApi.listFormulariosBeneficiaria(beneficiariaId, params);
        if (!resp.success) {
          setRequestError(resp.message || 'Não foi possível carregar os formulários desta beneficiária.');
          setRows((prev) => (append ? prev : []));
          setHasMore(false);
          setTotalRegistros(null);
          return;
        }

        const fetched: Row[] = resp.data?.data ?? [];
        const meta = resp.data?.meta as { totais?: Partial<FormStats>; statusFilters?: Record<string, number> } | undefined;

        setRows((prev) => {
          const nextRows = append ? [...prev, ...fetched] : fetched;
          const aggregated = buildStats(nextRows, meta && !append && targetPage === 1 ? meta : undefined);
          setStats(aggregated);
          return nextRows;
        });

        const pagination = resp.data?.pagination ?? {};
        const currentPage = pagination.page ?? targetPage;
        const total = pagination.total ?? fetched.length;

        setPage(currentPage);
        setHasMore(Boolean(pagination.hasMore));
        setTotalRegistros(total);

        const trimmedSearch = search.trim();
        if (!append && targetPage === 1 && trimmedSearch) {
          setSearchHistory((prev) => {
            const next = [trimmedSearch, ...prev.filter((term) => term !== trimmedSearch)].slice(0, 6);
            if (historyKey) {
              localStorage.setItem(historyKey, JSON.stringify(next));
            }
            return next;
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [beneficiariaId, tipo, statusFilter, origemFilter, inicio, fim, search, historyKey]
  );

  useEffect(() => {
    fetchFormularios({ targetPage: 1, append: false });
  }, [fetchFormularios]);

  const filtered = useMemo(() => {
    if (!search) return rows;
    const needle = search.toLowerCase();
    return rows.filter((row) => JSON.stringify(row.dados || {}).toLowerCase().includes(needle));
  }, [rows, search]);

  const availableTypes = useMemo(() => {
    const unique = Array.from(new Set(rows.map((row) => row.tipo)));
    return unique
      .map((key) => ({
        key,
        label: getTipoLabel(key),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [rows]);

  useEffect(() => {
    if (!historyKey) {
      setSearchHistory([]);
      return;
    }
    const storedHistory = localStorage.getItem(historyKey);
    if (storedHistory) {
      try {
        const parsed = JSON.parse(storedHistory);
        if (Array.isArray(parsed)) {
          setSearchHistory(parsed);
        }
      } catch {
        setSearchHistory([]);
      }
    } else {
      setSearchHistory([]);
    }
  }, [historyKey]);

  useEffect(() => {
    if (!preferencesKey || preferencesLoaded) return;
    try {
      const stored = localStorage.getItem(preferencesKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed) {
          if (typeof parsed.tipo === 'string') setTipo(parsed.tipo);
          if (typeof parsed.statusFilter === 'string') setStatusFilter(parsed.statusFilter);
          if (typeof parsed.origemFilter === 'string') setOrigemFilter(parsed.origemFilter);
          if (typeof parsed.inicio === 'string') setInicio(parsed.inicio);
          if (typeof parsed.fim === 'string') setFim(parsed.fim);
        }
      }
    } catch {
      // ignore parse errors
    } finally {
      setPreferencesLoaded(true);
    }
  }, [preferencesKey, preferencesLoaded]);

  useEffect(() => {
    if (!preferencesKey || !preferencesLoaded) return;
    const payload = {
      tipo,
      statusFilter,
      origemFilter,
      inicio,
      fim,
    };
    localStorage.setItem(preferencesKey, JSON.stringify(payload));
  }, [preferencesKey, preferencesLoaded, tipo, statusFilter, origemFilter, inicio, fim]);

  const quickStatusFilters = useMemo(
    () => [
      { label: 'Todos', value: 'todos' },
      { label: 'Completos', value: 'completo' },
      { label: 'Rascunhos', value: 'rascunho' },
      { label: 'Aprovados', value: 'aprovado' },
      { label: 'Revogados', value: 'revogado' },
    ],
    []
  );

  const applyDateRange = (range: 'hoje' | '7dias' | 'mes' | 'limpar' | '90dias') => {
    switch (range) {
      case 'hoje': {
        const today = dayjs().format('YYYY-MM-DD');
        setInicio(today);
        setFim(today);
        break;
      }
      case '7dias': {
        setInicio(dayjs().subtract(7, 'day').format('YYYY-MM-DD'));
        setFim(dayjs().format('YYYY-MM-DD'));
        break;
      }
      case 'mes': {
        setInicio(dayjs().startOf('month').format('YYYY-MM-DD'));
        setFim(dayjs().endOf('month').format('YYYY-MM-DD'));
        break;
      }
      case '90dias': {
        setInicio(dayjs().subtract(90, 'day').format('YYYY-MM-DD'));
        setFim(dayjs().format('YYYY-MM-DD'));
        break;
      }
      default: {
        setInicio('');
        setFim('');
      }
    }
    setPage(1);
  };

const clearHistory = () => {
  setSearchHistory([]);
  if (historyKey) {
    localStorage.removeItem(historyKey);
  }
};

const buildStats = (dataset: Row[], meta?: { totais?: Partial<FormStats>; statusFilters?: Record<string, number> }): FormStats => {
  if (meta?.totais) {
    return {
      total: meta.totais.total ?? dataset.length,
      concluidos: meta.totais.concluidos ?? dataset.filter((row) => row.status === 'concluido').length,
      pendentes: meta.totais.pendentes ?? dataset.filter((row) => row.status !== 'concluido').length,
      aprovados: meta.totais.aprovados ?? dataset.filter((row) => row.status === 'aprovado').length,
      statusFilters: meta.statusFilters ?? dataset.reduce<Record<string, number>>((acc, row) => {
        const key = row.status ?? 'indefinido';
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      }, {}),
    };
  }

  const statusFilters = dataset.reduce<Record<string, number>>((acc, row) => {
    const key = row.status ?? 'indefinido';
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  return {
    total: dataset.length,
    concluidos: statusFilters.concluido ?? 0,
    pendentes: dataset.length - (statusFilters.concluido ?? 0),
    aprovados: statusFilters.aprovado ?? 0,
    statusFilters,
  };
};

  const exportPdf = async (row: Row) => {
    if (!EXPORTABLE_FORM_TYPES.has(row.tipo)) {
      return;
    }
    try {
      const blob = await formulariosApi.exportFormularioPdf(row.tipo, row.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `form_${row.tipo}_${row.id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // noop
    }
  };

  const openForm = (row: Row) => {
    const config = FORM_TYPE_CONFIG[row.tipo];
    if (config?.openPath) {
      location.hash = config.openPath(beneficiariaId, row);
      return;
    }
    location.hash = `#/formularios/${row.tipo}?registro=${row.id}&beneficiaria_id=${row.beneficiaria_id}`;
  };

  const handleLoadMore = () => {
    if (loading || !hasMore) return;
    fetchFormularios({ targetPage: page + 1, append: true });
  };

  const clearDates = () => {
    setInicio('');
    setFim('');
  };

  return (
    <div className="p-4">
      <Card>
        <CardHeader>
          <CardTitle>Formulários da Beneficiária</CardTitle>
        </CardHeader>
        <CardContent>
          <FeedbackBanner
            title="Dica rápida"
            description="Filtre por tipo, status ou período para localizar formulários específicos. Você pode abrir o registro completo ou exportá-lo em PDF diretamente nos resultados."
            variant="tip"
            storageKey={`banner-formularios-${beneficiariaId}`}
          />

          <div className="grid gap-4 md:grid-cols-4 mb-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Total registrados</p>
                <p className="text-2xl font-semibold text-foreground">{stats.total}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Concluídos</p>
                <p className="text-2xl font-semibold text-emerald-600">{stats.concluidos}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Aprovados</p>
                <p className="text-2xl font-semibold text-blue-600">{stats.aprovados}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Pendentes</p>
                <p className="text-2xl font-semibold text-amber-600">{stats.pendentes}</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-3 mb-4">
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              {Object.entries(stats.statusFilters).map(([statusKey, count]) => (
                <span
                  key={statusKey}
                  className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-foreground"
                >
                  <span className="font-medium">{formatStatusLabel(statusKey)}</span>
                  <span>{count}</span>
                </span>
              ))}
            </div>

            <div className="flex flex-col gap-2 md:flex-row md:items-center">
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className="md:w-56"><SelectValue placeholder="Tipo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os tipos</SelectItem>
                  {availableTypes.map(({ key, label }) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="md:w-56"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={origemFilter} onValueChange={setOrigemFilter}>
                <SelectTrigger className="md:w-60"><SelectValue placeholder="Origem" /></SelectTrigger>
                <SelectContent>
                  {ORIGEM_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2 md:flex-row md:items-center">
              <Input
                type="date"
                value={inicio}
                onChange={(event) => setInicio(event.target.value)}
                className="md:w-44"
              />
              <Input
                type="date"
                value={fim}
                onChange={(event) => setFim(event.target.value)}
                className="md:w-44"
              />
              {(inicio || fim) && (
                <Button variant="ghost" onClick={clearDates}>
                  Limpar datas
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Status rápido:</span>
              {quickStatusFilters.map(({ label, value }) => (
                <Button
                  key={value}
                  size="sm"
                  variant={statusFilter === value ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Período rápido:</span>
              <Button size="sm" variant="outline" onClick={() => applyDateRange('hoje')}>Hoje</Button>
              <Button size="sm" variant="outline" onClick={() => applyDateRange('7dias')}>Últimos 7 dias</Button>
              <Button size="sm" variant="outline" onClick={() => applyDateRange('mes')}>Este mês</Button>
              <Button size="sm" variant="outline" onClick={() => applyDateRange('90dias')}>Últimos 90 dias</Button>
              <Button size="sm" variant="ghost" onClick={() => applyDateRange('limpar')}>Limpar período</Button>
            </div>

            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <Input
                placeholder="Buscar no conteúdo (local)"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="md:max-w-sm"
              />
              <div className="flex gap-2 md:justify-end">
                <Button
                  variant="outline"
                  onClick={() => fetchFormularios({ targetPage: 1, append: false })}
                  disabled={loading}
                >
                  {loading ? 'Atualizando...' : 'Atualizar'}
                </Button>
                <Button asChild>
                  <Link to={`/beneficiarias/${beneficiariaId}/formularios/evolucao`}>Ver evolução</Link>
                </Button>
              </div>
            </div>

            {searchHistory.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Buscas recentes:</span>
                {searchHistory.map((term) => (
                  <Button
                    key={term}
                    size="sm"
                    variant="secondary"
                    onClick={() => setSearch(term)}
                  >
                    {term}
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={clearHistory}>
                  Limpar histórico
                </Button>
              </div>
            )}
          </div>

          {totalRegistros !== null && (
            <div className="text-xs text-muted-foreground mb-3">
              {totalRegistros} {totalRegistros === 1 ? 'formulário' : 'formulários'} encontrados
            </div>
          )}

          {requestError && (
            <Alert variant="destructive" className="mb-4">
              <AlertTitle>Erro ao carregar formulários</AlertTitle>
              <AlertDescription>
                {requestError} Tente atualizar a página ou ajustar os filtros aplicados.
              </AlertDescription>
            </Alert>
          )}

          {loading && rows.length === 0 && (
            <div className="grid gap-2 mb-4">
              {[1, 2, 3].map((index) => (
                <div key={index} className="flex flex-col gap-2 rounded border border-border/60 bg-muted/30 p-3">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </div>
          )}

          <div className="grid gap-2">
            {filtered.map((row) => (
              <div key={`${row.tipo}-${row.id}`} className="flex flex-col gap-3 rounded border p-3 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-medium">{getTipoLabel(row.tipo)}</div>
                    {row.status && (
                      <Badge variant={row.status === 'completo' ? 'default' : 'secondary'} className="uppercase">
                        {row.status}
                      </Badge>
                    )}
                    {row.categoria && (
                      <Badge variant="outline">{row.categoria}</Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDateTime(row.created_at)}
                    {row.created_at && ' • '}
                    Registrado por {getResponsavel(row)}
                    {row.origem && ` • Origem: ${row.origem.replace(/_/g, ' ')}`}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Formulário #{row.id}
                    {row.termo_categoria && ` • Categoria do termo: ${row.termo_categoria}`}
                  </div>
                  {row.observacoes && (
                    <div className="text-xs text-muted-foreground">
                      Observações: {row.observacoes}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => openForm(row)}>
                    Abrir
                  </Button>
                  {EXPORTABLE_FORM_TYPES.has(row.tipo) && (
                    <Button variant="outline" size="sm" onClick={() => exportPdf(row)}>
                      Exportar PDF
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="py-6 text-center text-sm text-muted-foreground">
                {loading ? 'Carregando formulários...' : 'Nenhum formulário encontrado'}
              </div>
            )}
          </div>

          {hasMore && (
            <div className="mt-4 flex justify-center">
              <Button onClick={handleLoadMore} disabled={loading}>
                {loading ? 'Carregando...' : 'Carregar mais'}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
const EXPORTABLE_FORM_TYPES = new Set([
  'anamnese',
  'ficha_evolucao',
  'termos_consentimento',
  'visao_holistica',
  'roda_vida',
]);
