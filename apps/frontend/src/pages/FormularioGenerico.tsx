import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileText, ArrowLeft, Save, Download, Eye, EyeOff, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { apiService, formulariosApi } from "@/services/apiService";

const formularioTitles: { [key: string]: string } = {
  "declaracao": "Declaração de Comparecimento",
  "recibo": "Recibo de Benefício", 
  "anamnese": "Anamnese Social",
  "evolucao": "Ficha de Evolução",
  "termo": "Termo de Consentimento",
  "visao": "Visão Holística",
  "roda-vida": "Roda da Vida",
  "plano": "Plano de Ação",
  "matricula": "Matrícula de Projetos"
};

export default function FormularioGenerico() {
  const { tipo } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const query = new URLSearchParams(useLocation().search);
  const beneficiariaIdParam = query.get('beneficiaria_id');
  const registroParam = query.get('registro');
  const beneficiariaId = beneficiariaIdParam ? Number(beneficiariaIdParam) : undefined;
  const registroId = registroParam ? Number(registroParam) : undefined;
  const viewingExisting = Boolean(tipo && registroId && !Number.isNaN(registroId));
  const titulo = formularioTitles[tipo || ""] || (tipo ? tipo : "Formulário");

  const [status, setStatus] = useState('completo');
  const [observacoes, setObservacoes] = useState('');
  const [dadosText, setDadosText] = useState('{}');
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<{ id: number } | null>(null);
  const [loadingRegistro, setLoadingRegistro] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [registroMeta, setRegistroMeta] = useState<{
    created_at?: string;
    updated_at?: string;
    usuario_id?: number | null;
    origem?: string | null;
    responsavel?: string | null;
  }>({});
  const [beneficiariaNome, setBeneficiariaNome] = useState<string | null>(null);
  const toObj = () => { try { return JSON.parse(dadosText || '{}'); } catch { return {}; } };
  const setObj = (obj: any) => setDadosText(JSON.stringify(obj, null, 2));

  useEffect(() => {
    if (!beneficiariaId || Number.isNaN(beneficiariaId)) return;
    let cancelled = false;

    const fetchBeneficiaria = async () => {
      try {
        const response = await apiService.getBeneficiaria(beneficiariaId);
        if (!cancelled && response.success && response.data) {
          setBeneficiariaNome(response.data.nome_completo ?? null);
        }
      } catch (error) {
        if (!cancelled) {
          setBeneficiariaNome(null);
        }
      }
    };

    fetchBeneficiaria();

    return () => {
      cancelled = true;
    };
  }, [beneficiariaId]);

  useEffect(() => {
    if (viewingExisting) return;
    if (!dadosText || dadosText === '{}') {
      const base: any = { resumo: '', itens: [] };
      if (tipo === 'triagem_inicial') base.resumo = 'Triagem inicial';
      if (tipo === 'avaliacao_risco') base.resumo = 'Avaliação de risco';
      if (tipo === 'acompanhamento_mensal') base.mes_referencia = new Date().toISOString().slice(0, 7);
      if (tipo === 'avaliacao_final') base.resumo = 'Avaliação final';
      setDadosText(JSON.stringify(base, null, 2));
    }
  }, [tipo, viewingExisting]);

  useEffect(() => {
    if (!viewingExisting || !tipo || !registroId || Number.isNaN(registroId)) {
      return;
    }

    let cancelled = false;

    const fetchRegistro = async () => {
      try {
        setLoadingRegistro(true);
        setLoadError(null);
        const response = await formulariosApi.getFormulario(tipo, registroId);
        if (cancelled) return;

        if (response.success && response.data) {
          const payload = response.data;
          setStatus(payload.status ?? 'completo');
          setObservacoes(payload.observacoes ?? '');
          setObj(payload.dados ?? {});
          setCreated({ id: payload.id });
          setRegistroMeta({
            created_at: payload.created_at,
            updated_at: payload.updated_at,
            usuario_id: payload.usuario_id ?? payload.created_by ?? null,
            origem: payload.origem ?? payload.source ?? null,
            responsavel: payload.created_by_name ?? null,
          });
          if (!beneficiariaId && payload.beneficiaria_id) {
            const idNumber = Number(payload.beneficiaria_id);
            if (!Number.isNaN(idNumber)) {
              try {
                const beneficiaria = await apiService.getBeneficiaria(idNumber);
                if (!cancelled && beneficiaria.success && beneficiaria.data) {
                  setBeneficiariaNome(beneficiaria.data.nome_completo ?? null);
                }
              } catch {
                // silencioso
              }
            }
          }
        } else {
          setLoadError(response.message || 'Não foi possível carregar o registro');
        }
      } catch (error: any) {
        if (!cancelled) {
          setLoadError(error?.message || 'Erro ao carregar registro');
        }
      } finally {
        if (!cancelled) {
          setLoadingRegistro(false);
        }
      }
    };

    fetchRegistro();

    return () => {
      cancelled = true;
    };
  }, [viewingExisting, tipo, registroId, beneficiariaId]);

  const parsedData = useMemo(() => {
    try {
      return dadosText ? JSON.parse(dadosText) : null;
    } catch {
      return null;
    }
  }, [dadosText]);

  const groupedItems = useMemo(() => {
    if (!parsedData || typeof parsedData !== 'object') return null;
    const itens = (parsedData as any).itens;
    if (!Array.isArray(itens)) return null;

    const groups = new Map<string, any[]>();

    itens.forEach((item: any, index: number) => {
      const groupKey = (typeof item?.grupo === 'string' && item.grupo.trim().length > 0)
        ? item.grupo
        : 'Informações';
      if (!groups.has(groupKey)) {
        groups.set(groupKey, []);
      }
      groups.get(groupKey)!.push({ ...item, __index: index });
    });

    return Array.from(groups.entries());
  }, [parsedData]);

  const otherEntries = useMemo(() => {
    if (!parsedData || typeof parsedData !== 'object' || Array.isArray(parsedData)) return [];
    return Object.entries(parsedData).filter(([key]) => key !== 'itens' && key !== 'resumo');
  }, [parsedData]);

  const formatAnswer = (value: any): string => {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
    if (Array.isArray(value)) {
      if (value.length === 0) return '—';
      return value.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ');
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value, null, 2);
      } catch {
        return String(value);
      }
    }
    const text = String(value).trim();
    return text.length > 0 ? text : '—';
  };

  const formatKey = (key: string) =>
    key
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (match) => match.toUpperCase());

  const formatStatusLabel = (value?: string | null) => {
    if (!value) return 'Sem status';
    const normalized = value.toLowerCase();
    switch (normalized) {
      case 'completo':
      case 'concluido':
      case 'concluído':
        return 'Completo';
      case 'pendente':
        return 'Pendente';
      case 'rascunho':
        return 'Rascunho';
      case 'aprovado':
        return 'Aprovado';
      case 'revogado':
        return 'Revogado';
      default:
        return formatKey(value);
    }
  };

  const formatDateTime = (value?: string) => {
    if (!value) return '—';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  };

  const handleSave = async () => {
    try {
      if (!tipo) return;
      if (!beneficiariaId) {
        toast({ title: 'Informe a beneficiária', description: 'Use ?beneficiaria_id=ID na URL', variant: 'destructive' });
        return;
      }
      setSaving(true);
      let dados: any = {};
      try { dados = JSON.parse(dadosText); } catch { throw new Error('JSON inválido em dados'); }
      const resp = await formulariosApi.createFormulario(tipo, { beneficiaria_id: beneficiariaId, dados, status, observacoes });
      if (resp.success && resp.data) {
        setCreated({ id: resp.data.id });
        toast({ title: 'Salvo', description: `Formulário ${tipo} criado` });
      } else {
        throw new Error(resp.message || 'Falha ao salvar');
      }
    } catch (e: any) {
      toast({ title: 'Erro', description: e.message || 'Erro ao salvar', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    if (!tipo) return;
    const targetId = created?.id ?? (registroId && !Number.isNaN(registroId) ? registroId : undefined);
    if (!targetId) return;
    const blob = await formulariosApi.exportFormularioPdf(tipo, targetId);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `form_${tipo}_${targetId}.pdf`; a.click();
    URL.revokeObjectURL(url);
  };

  const beneficiariaLabel =
    beneficiariaNome ??
    (beneficiariaId && !Number.isNaN(beneficiariaId) ? `#${beneficiariaId}` : '—');

  const statusLabel = formatStatusLabel(status);
  const exportDisabled = !tipo || (!created?.id && !(registroId && !Number.isNaN(registroId)));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" asChild>
          <Link to={beneficiariaId ? `/beneficiarias/${beneficiariaId}/formularios` : '/beneficiarias'}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">{titulo}</h1>
          <p className="text-muted-foreground">
            {viewingExisting
              ? 'Consulte os dados registrados para este formulário.'
              : 'Preencha e salve os dados do formulário'}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" /> {titulo}
          </CardTitle>
          <CardDescription>Beneficiária: {beneficiariaLabel}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {viewingExisting ? (
            <>
              {loadingRegistro && (
                <div className="flex justify-center py-10">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              )}

              {!loadingRegistro && loadError && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                  {loadError}
                </div>
              )}

              {!loadingRegistro && !loadError && (
                <>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-lg border border-border/60 bg-muted/10 p-3">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Status</p>
                      <div className="mt-2">
                        <Badge variant="outline" className="uppercase">
                          {statusLabel}
                        </Badge>
                      </div>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/10 p-3">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Criado em</p>
                      <p className="mt-2 text-sm font-medium text-foreground">{formatDateTime(registroMeta.created_at)}</p>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/10 p-3">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Atualizado em</p>
                      <p className="mt-2 text-sm font-medium text-foreground">{formatDateTime(registroMeta.updated_at)}</p>
                    </div>
                    <div className="rounded-lg border border-border/60 bg-muted/10 p-3">
                      <p className="text-xs font-medium uppercase text-muted-foreground">Origem</p>
                      <p className="mt-2 text-sm font-medium text-foreground">
                        {registroMeta.origem ? formatKey(registroMeta.origem) : '—'}
                      </p>
                    </div>
                  </div>

                  {observacoes && (
                    <div className="rounded-lg border border-border/60 bg-muted/10 p-4">
                      <h3 className="text-sm font-semibold">Observações</h3>
                      <p className="mt-1 text-sm text-muted-foreground whitespace-pre-line">{observacoes}</p>
                    </div>
                  )}

                  {parsedData?.resumo && typeof parsedData.resumo === 'string' && parsedData.resumo.trim().length > 0 && (
                    <div className="rounded-lg border border-border/60 bg-muted/10 p-4">
                      <h3 className="text-sm font-semibold">Resumo</h3>
                      <p className="mt-1 text-sm text-muted-foreground whitespace-pre-line">{parsedData.resumo}</p>
                    </div>
                  )}

                  {groupedItems && groupedItems.length > 0 && (
                    <div className="space-y-4">
                      {groupedItems.map(([group, items]) => (
                        <div key={group} className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
                          <h4 className="text-sm font-semibold text-foreground">{group}</h4>
                          <Separator className="my-3" />
                          <div className="space-y-3">
                            {items.map((item: any) => (
                              <div key={`${group}-${item.__index}`} className="space-y-1">
                                <p className="text-sm font-medium text-foreground">
                                  {item.pergunta || item.titulo || formatKey(`Campo ${item.__index + 1}`)}
                                </p>
                                <p className="text-sm text-muted-foreground whitespace-pre-line">
                                  {formatAnswer(item.resposta ?? item.valor ?? item.resposta_texto ?? item.descricao)}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {(!groupedItems || groupedItems.length === 0) && otherEntries.length > 0 && (
                    <div className="rounded-lg border border-border/60 bg-card p-4 shadow-sm">
                      <h3 className="mb-3 text-sm font-semibold text-foreground">Dados do formulário</h3>
                      <div className="space-y-3">
                        {otherEntries.map(([key, value]) => (
                          <div key={key}>
                            <p className="text-sm font-medium text-foreground">{formatKey(key)}</p>
                            <p className="mt-1 text-sm text-muted-foreground whitespace-pre-line">
                              {formatAnswer(value)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowRawJson((prev) => !prev)}>
                  {showRawJson ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
                  {showRawJson ? 'Ocultar JSON bruto' : 'Ver JSON bruto'}
                </Button>
                <Button variant="outline" size="sm" onClick={handleExport} disabled={exportDisabled}>
                  <Download className="mr-2 h-4 w-4" /> Exportar PDF
                </Button>
              </div>

              {showRawJson && (
                <Textarea rows={16} value={dadosText} readOnly className="font-mono text-sm" />
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm">Status</label>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="completo">Completo</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="rascunho">Rascunho</SelectItem>
                      <SelectItem value="arquivado">Arquivado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-sm">Observações</label>
                  <Input value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Observações gerais" />
                </div>
              </div>

              {tipo && (
                <div className="space-y-3 rounded border border-border/60 p-3">
                  <div className="text-sm font-semibold">Campos do tipo: {tipo}</div>
                  {tipo === 'triagem_inicial' && (
                    <>
                      <label className="mb-1 block text-sm">Resumo</label>
                      <Input value={toObj().resumo || ''} onChange={(e) => { const o = toObj(); o.resumo = e.target.value; setObj(o); }} />
                      <label className="mb-1 block text-sm">Prioridade</label>
                      <Select value={toObj().prioridade || 'normal'} onValueChange={(v) => { const o = toObj(); o.prioridade = v; setObj(o); }}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="baixa">Baixa</SelectItem>
                          <SelectItem value="normal">Normal</SelectItem>
                          <SelectItem value="alta">Alta</SelectItem>
                        </SelectContent>
                      </Select>
                    </>
                  )}
                  {tipo === 'avaliacao_risco' && (
                    <>
                      <label className="mb-1 block text-sm">Nível de risco</label>
                      <Select value={toObj().nivel || 'medio'} onValueChange={(v) => { const o = toObj(); o.nivel = v; setObj(o); }}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="baixo">Baixo</SelectItem>
                          <SelectItem value="medio">Médio</SelectItem>
                          <SelectItem value="alto">Alto</SelectItem>
                        </SelectContent>
                      </Select>
                      <label className="mb-1 block text-sm">Observações</label>
                      <Textarea rows={4} value={toObj().observacoes || ''} onChange={(e) => { const o = toObj(); o.observacoes = e.target.value; setObj(o); }} />
                    </>
                  )}
                  {tipo === 'acompanhamento_mensal' && (
                    <>
                      <label className="mb-1 block text-sm">Mês de referência (YYYY-MM)</label>
                      <Input value={toObj().mes_referencia || ''} onChange={(e) => { const o = toObj(); o.mes_referencia = e.target.value; setObj(o); }} />
                      <label className="mb-1 block text-sm">Evolução</label>
                      <Textarea rows={4} value={toObj().evolucao || ''} onChange={(e) => { const o = toObj(); o.evolucao = e.target.value; setObj(o); }} />
                    </>
                  )}
                  {tipo === 'avaliacao_final' && (
                    <>
                      <label className="mb-1 block text-sm">Resultado</label>
                      <Textarea rows={4} value={toObj().resultado || ''} onChange={(e) => { const o = toObj(); o.resultado = e.target.value; setObj(o); }} />
                      <label className="mb-1 block text-sm">Próximos passos</label>
                      <Textarea rows={3} value={toObj().proximos_passos || ''} onChange={(e) => { const o = toObj(); o.proximos_passos = e.target.value; setObj(o); }} />
                    </>
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm">Dados (JSON)</label>
                <Textarea rows={16} value={dadosText} onChange={(e) => setDadosText(e.target.value)} className="font-mono" />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={handleSave} disabled={saving}>
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? 'Salvando...' : 'Salvar'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => beneficiariaId && navigate(`/beneficiarias/${beneficiariaId}/formularios`)}
                >
                  Cancelar
                </Button>
                <Button variant="outline" onClick={handleExport} disabled={exportDisabled}>
                  <Download className="mr-2 h-4 w-4" /> Exportar PDF
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
