import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { ArrowLeft, Target, Plus, Trash2, Calendar, User, CheckCircle, AlertTriangle, Clock, TrendingUp } from 'lucide-react';
import { apiService } from '@/services/apiService';

interface Acao {
  id?: number;
  descricao: string;
  objetivo_especifico: string;
  prazo: string;
  responsavel: string;
  recursos_necessarios: string;
  indicadores_sucesso: string;
  status: 'pendente' | 'em_andamento' | 'concluida' | 'cancelada';
  prioridade: 'baixa' | 'media' | 'alta';
  observacoes: string;
  data_inicio?: string;
  data_conclusao?: string;
}

interface PlanoAcao {
  beneficiaria_id: number;
  titulo: string;
  objetivo_geral: string;
  data_elaboracao: string;
  data_inicio: string;
  data_prevista_conclusao: string;
  situacao_atual: string;
  resultados_esperados: string;
  areas_prioritarias?: string[];
  
  acoes: Acao[];
  
  // Acompanhamento
  frequencia_monitoramento: 'semanal' | 'quinzenal' | 'mensal' | 'bimestral';
  criterios_avaliacao: string;
  indicadores_gerais: string;
  
  // Responsáveis
  profissional_responsavel: string;
  equipe_envolvida: string;
  participacao_beneficiaria: string;
  
  // Observações
  observacoes_gerais: string;
  revisao_necessaria: boolean;
  data_proxima_revisao: string;
}

type PlanoAcaoItemStatus = 'pendente' | 'em_andamento' | 'concluida' | 'cancelada';

interface PlanoAcaoApiItem {
  id: number;
  titulo: string;
  responsavel: string | null;
  prazo: string | null;
  status?: PlanoAcaoItemStatus | null;
  suporte_oferecido?: string | null;
  criado_em?: string | null;
  atualizado_em?: string | null;
}

interface PlanoAcaoApi {
  id: number;
  beneficiaria_id: number;
  objetivo_principal: string;
  areas_prioritarias?: string[] | null;
  observacoes?: string | null;
  primeira_avaliacao_em?: string | null;
  primeira_avaliacao_nota?: string | null;
  segunda_avaliacao_em?: string | null;
  segunda_avaliacao_nota?: string | null;
  assinatura_beneficiaria?: string | null;
  assinatura_responsavel?: string | null;
  itens?: PlanoAcaoApiItem[];
}

interface PlanoAcaoExtraObservacoes {
  titulo?: string;
  objetivo_geral?: string;
  situacao_atual?: string;
  resultados_esperados?: string;
  equipe_envolvida?: string;
  participacao_beneficiaria?: string;
  observacoes_gerais?: string;
  criterios_avaliacao?: string;
  indicadores_gerais?: string;
  frequencia_monitoramento?: PlanoAcao['frequencia_monitoramento'];
  data_elaboracao?: string;
  data_inicio?: string;
  data_prevista_conclusao?: string;
  revisao_necessaria?: boolean;
  data_proxima_revisao?: string;
  profissional_responsavel?: string;
  itens_detalhes?: Array<Partial<Acao> & { id?: number; ordem?: number }>;
}

const parsePlanoObservacoes = (value: unknown): PlanoAcaoExtraObservacoes => {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as PlanoAcaoExtraObservacoes;
    } catch {
      return { observacoes_gerais: value };
    }
  }
  if (typeof value === 'object' && value !== null) {
    return value as PlanoAcaoExtraObservacoes;
  }
  return {};
};

const createDefaultPlanoData = (beneficiariaId: number): PlanoAcao => {
  const today = new Date().toISOString().split('T')[0];
  return {
    beneficiaria_id: beneficiariaId,
    titulo: '',
    objetivo_geral: '',
    data_elaboracao: today,
    data_inicio: today,
    data_prevista_conclusao: '',
    situacao_atual: '',
    resultados_esperados: '',
    areas_prioritarias: [],
    acoes: [],
    frequencia_monitoramento: 'mensal',
    criterios_avaliacao: '',
    indicadores_gerais: '',
    profissional_responsavel: 'Usuário Logado',
    equipe_envolvida: '',
    participacao_beneficiaria: '',
    observacoes_gerais: '',
    revisao_necessaria: false,
    data_proxima_revisao: ''
  };
};

const buildSuporteResumo = (acao: Acao): string | null => {
  const partes = [
    acao.objetivo_especifico ? `Objetivo: ${acao.objetivo_especifico}` : null,
    acao.recursos_necessarios ? `Recursos: ${acao.recursos_necessarios}` : null,
    acao.indicadores_sucesso ? `Indicadores: ${acao.indicadores_sucesso}` : null,
    acao.observacoes ? `Observações: ${acao.observacoes}` : null,
  ].filter(Boolean);
  return partes.length ? partes.join(' | ') : null;
};

const mapPlanoApiToForm = (plano: PlanoAcaoApi, beneficiariaId: number): PlanoAcao => {
  const base = createDefaultPlanoData(beneficiariaId);
  const extra = parsePlanoObservacoes(plano.observacoes);
  const itensDetalhes = Array.isArray(extra.itens_detalhes) ? extra.itens_detalhes : [];

  const acoes = (plano.itens ?? []).map((item, index): Acao => {
    const detalhe =
      itensDetalhes.find((det) => typeof det.id === 'number' && det.id === item.id) ||
      itensDetalhes[index] ||
      {};

    const suporte = item.suporte_oferecido || '';
    const recursosFromSuporte = suporte.includes('Recursos:')
      ? suporte.replace(/^.*Recursos:\s*/i, '').split('|')[0]?.trim()
      : suporte || '';

    return {
      id: item.id,
      descricao: typeof detalhe.descricao === 'string' ? detalhe.descricao : item.titulo || '',
      objetivo_especifico: typeof detalhe.objetivo_especifico === 'string' ? detalhe.objetivo_especifico : '',
      prazo: item.prazo ?? '',
      responsavel: item.responsavel ?? '',
      recursos_necessarios:
        typeof detalhe.recursos_necessarios === 'string' ? detalhe.recursos_necessarios : recursosFromSuporte,
      indicadores_sucesso:
        typeof detalhe.indicadores_sucesso === 'string' ? detalhe.indicadores_sucesso : '',
      status: (item.status as PlanoAcaoItemStatus) || 'pendente',
      prioridade:
        (detalhe.prioridade as Acao['prioridade']) ||
        (detalhe.prioridade === 'alta' || detalhe.prioridade === 'baixa' ? detalhe.prioridade : 'media'),
      observacoes: typeof detalhe.observacoes === 'string' ? detalhe.observacoes : '',
      data_inicio: typeof detalhe.data_inicio === 'string' ? detalhe.data_inicio : '',
      data_conclusao: typeof detalhe.data_conclusao === 'string' ? detalhe.data_conclusao : '',
    };
  });

  return {
    ...base,
    beneficiaria_id: plano.beneficiaria_id ?? beneficiariaId,
    titulo: typeof extra.titulo === 'string' ? extra.titulo : base.titulo,
    objetivo_geral:
      typeof extra.objetivo_geral === 'string'
        ? extra.objetivo_geral
        : plano.objetivo_principal ?? base.objetivo_geral,
    data_elaboracao:
      typeof extra.data_elaboracao === 'string' && extra.data_elaboracao
        ? extra.data_elaboracao
        : base.data_elaboracao,
    data_inicio:
      plano.primeira_avaliacao_em ??
      (typeof extra.data_inicio === 'string' ? extra.data_inicio : base.data_inicio),
    data_prevista_conclusao:
      plano.segunda_avaliacao_em ??
      (typeof extra.data_prevista_conclusao === 'string' ? extra.data_prevista_conclusao : base.data_prevista_conclusao),
    situacao_atual: typeof extra.situacao_atual === 'string' ? extra.situacao_atual : base.situacao_atual,
    resultados_esperados:
      typeof extra.resultados_esperados === 'string' ? extra.resultados_esperados : base.resultados_esperados,
    areas_prioritarias:
      Array.isArray(plano.areas_prioritarias) && plano.areas_prioritarias.length
        ? plano.areas_prioritarias
        : Array.isArray(base.areas_prioritarias)
          ? base.areas_prioritarias
          : [],
    acoes: acoes.length ? acoes : base.acoes,
    frequencia_monitoramento:
      (extra.frequencia_monitoramento as PlanoAcao['frequencia_monitoramento']) ?? base.frequencia_monitoramento,
    criterios_avaliacao: typeof extra.criterios_avaliacao === 'string' ? extra.criterios_avaliacao : base.criterios_avaliacao,
    indicadores_gerais: typeof extra.indicadores_gerais === 'string' ? extra.indicadores_gerais : base.indicadores_gerais,
    profissional_responsavel:
      plano.assinatura_responsavel ??
      (typeof extra.profissional_responsavel === 'string' ? extra.profissional_responsavel : base.profissional_responsavel),
    equipe_envolvida: typeof extra.equipe_envolvida === 'string' ? extra.equipe_envolvida : base.equipe_envolvida,
    participacao_beneficiaria:
      plano.assinatura_beneficiaria ??
      (typeof extra.participacao_beneficiaria === 'string'
        ? extra.participacao_beneficiaria
        : base.participacao_beneficiaria),
    observacoes_gerais: typeof extra.observacoes_gerais === 'string' ? extra.observacoes_gerais : base.observacoes_gerais,
    revisao_necessaria:
      typeof extra.revisao_necessaria === 'boolean' ? extra.revisao_necessaria : base.revisao_necessaria,
    data_proxima_revisao:
      typeof extra.data_proxima_revisao === 'string' ? extra.data_proxima_revisao : base.data_proxima_revisao,
  };
};

const buildPlanoPayload = (plano: PlanoAcao, beneficiariaId: number) => {
  const itensDetalhes = (plano.acoes || []).map((acao, index) => ({
    id: acao.id ?? index,
    descricao: acao.descricao,
    objetivo_especifico: acao.objetivo_especifico,
    recursos_necessarios: acao.recursos_necessarios,
    indicadores_sucesso: acao.indicadores_sucesso,
    observacoes: acao.observacoes,
    prioridade: acao.prioridade,
    data_inicio: acao.data_inicio,
    data_conclusao: acao.data_conclusao,
    responsavel: acao.responsavel,
    ordem: index,
  }));

  const observacoesJson: PlanoAcaoExtraObservacoes = {
    titulo: plano.titulo,
    situacao_atual: plano.situacao_atual,
    resultados_esperados: plano.resultados_esperados,
    equipe_envolvida: plano.equipe_envolvida,
    participacao_beneficiaria: plano.participacao_beneficiaria,
    observacoes_gerais: plano.observacoes_gerais,
    criterios_avaliacao: plano.criterios_avaliacao,
    indicadores_gerais: plano.indicadores_gerais,
    frequencia_monitoramento: plano.frequencia_monitoramento,
    data_elaboracao: plano.data_elaboracao,
    data_prevista_conclusao: plano.data_prevista_conclusao,
    revisao_necessaria: plano.revisao_necessaria,
    data_proxima_revisao: plano.data_proxima_revisao,
    itens_detalhes: itensDetalhes,
  };

  const objetivoPrincipal = plano.objetivo_geral?.trim() || plano.titulo?.trim() || 'Plano de ação';
  const itensPayload = (plano.acoes || []).map((acao, index) => ({
    titulo: acao.descricao?.trim() || `Ação ${index + 1}`,
    responsavel: acao.responsavel?.trim() || null,
    prazo: acao.prazo || null,
    status: acao.status || 'pendente',
    suporte_oferecido: buildSuporteResumo(acao),
  }));

  return {
    beneficiaria_id: beneficiariaId,
    objetivo_principal: objetivoPrincipal,
    areas_prioritarias: Array.isArray(plano.areas_prioritarias) ? plano.areas_prioritarias : [],
    observacoes: JSON.stringify(observacoesJson),
    primeira_avaliacao_em: plano.data_inicio || null,
    primeira_avaliacao_nota: null,
    segunda_avaliacao_em: plano.data_prevista_conclusao || null,
    segunda_avaliacao_nota: null,
    assinatura_beneficiaria: plano.participacao_beneficiaria || null,
    assinatura_responsavel: plano.profissional_responsavel || null,
    itens: itensPayload,
  };
};

export default function PlanoAcao() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const beneficiariaId = useMemo(() => parseInt(id ?? '0', 10), [id]);
  const [loading, setLoading] = useState(false);
  const [carregandoPlano, setCarregandoPlano] = useState(false);
  const [planoError, setPlanoError] = useState<string | null>(null);
  const [planoId, setPlanoId] = useState<number | null>(null);
  const [beneficiaria, setBeneficiaria] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'planejamento' | 'acoes' | 'monitoramento'>('planejamento');
  const [planoData, setPlanoData] = useState<PlanoAcao>(createDefaultPlanoData(beneficiariaId));

  useEffect(() => {
    setPlanoData(createDefaultPlanoData(beneficiariaId));
    setPlanoId(null);
  }, [beneficiariaId]);

  const carregarBeneficiaria = useCallback(async () => {
    if (!id) return;
    try {
      const response = await apiService.getBeneficiaria(id);
      if (response.success) {
        setBeneficiaria(response.data);
      }
    } catch (error) {
      console.error('Erro ao carregar beneficiária:', error);
    }
  }, [id]);

  const carregarPlanoAcao = useCallback(async () => {
    if (!beneficiariaId) return;
    try {
      setCarregandoPlano(true);
      setPlanoError(null);
      const response = await apiService.get('/planos-acao', {
        params: { beneficiaria_id: beneficiariaId }
      } as any);

      if (!response.success) {
        setPlanoError(response.message || 'Não foi possível carregar o plano de ação.');
        setPlanoId(null);
        setPlanoData(createDefaultPlanoData(beneficiariaId));
        return;
      }

      const payload = response.data as { data?: PlanoAcaoApi[] } | PlanoAcaoApi[] | undefined;
      const registros = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
          ? payload!.data!
          : [];

      if (registros.length === 0) {
        setPlanoId(null);
        setPlanoData(createDefaultPlanoData(beneficiariaId));
        return;
      }

      const planoSelecionado = registros[0];
      setPlanoId(planoSelecionado.id);
      setPlanoData(mapPlanoApiToForm(planoSelecionado, beneficiariaId));
    } catch (error) {
      console.error('Erro ao carregar plano de ação:', error);
      setPlanoError('Erro de conexão ao carregar o plano de ação.');
      setPlanoId(null);
      setPlanoData(createDefaultPlanoData(beneficiariaId));
    } finally {
      setCarregandoPlano(false);
    }
  }, [beneficiariaId]);

  useEffect(() => {
    if (id) {
      carregarBeneficiaria();
      carregarPlanoAcao();
    }
  }, [id, carregarBeneficiaria, carregarPlanoAcao]);

  const adicionarAcao = () => {
    const novaAcao: Acao = {
      descricao: '',
      objetivo_especifico: '',
      prazo: '',
      responsavel: '',
      recursos_necessarios: '',
      indicadores_sucesso: '',
      status: 'pendente',
      prioridade: 'media',
      observacoes: ''
    };

    setPlanoData({
      ...planoData,
      acoes: [...(planoData.acoes || []), novaAcao]
    });
  };

  const removerAcao = (index: number) => {
    const acoes = [...(planoData.acoes || [])];
    acoes.splice(index, 1);
    setPlanoData({ ...planoData, acoes });
  };

  const updateAcao = (index: number, field: keyof Acao, value: any) => {
    const acoes = [...(planoData.acoes || [])];
    acoes[index] = { ...acoes[index], [field]: value };
    setPlanoData({ ...planoData, acoes });
  };

  const salvarPlanoAcao = async () => {
    if (!planoData.titulo || !planoData.objetivo_geral || (planoData.acoes || []).length === 0) {
      alert('Preencha pelo menos o título, objetivo geral e adicione uma ação');
      return;
    }

    try {
      setLoading(true);
      if (!beneficiariaId) {
        throw new Error('ID da beneficiária inválido');
      }

      const payload = buildPlanoPayload(planoData, beneficiariaId);
      const response = planoId
        ? await apiService.put(`/planos-acao/${planoId}`, payload)
        : await apiService.post('/planos-acao', payload);

      if (response.success) {
        const data = (response.data as { data?: PlanoAcaoApi })?.data || (response.data as PlanoAcaoApi) || null;
        if (data && typeof (data as any).id === 'number') {
          setPlanoId((data as any).id);
          setPlanoData(mapPlanoApiToForm(data as PlanoAcaoApi, beneficiariaId));
        }
        alert(planoId ? 'Plano de Ação atualizado com sucesso!' : 'Plano de Ação salvo com sucesso!');
        navigate(`/beneficiarias/${id}`);
      }
    } catch (error) {
      console.error('Erro ao salvar plano de ação:', error);
      alert('Erro ao salvar plano de ação');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'concluida': return 'text-green-500';
      case 'em_andamento': return 'text-blue-500';
      case 'cancelada': return 'text-red-500';
      default: return 'text-yellow-500';
    }
  };

  const getPrioridadeColor = (prioridade: string) => {
    switch (prioridade) {
      case 'alta': return 'border-red-200 bg-red-50';
      case 'baixa': return 'border-green-200 bg-green-50';
      default: return 'border-yellow-200 bg-yellow-50';
    }
  };

  const generatePAEDI = (beneficiaria: any) => {
    if (!beneficiaria) return 'N/A';
    const dataCriacao = new Date(beneficiaria.data_cadastro || beneficiaria.data_criacao);
    const ano = dataCriacao.getFullYear().toString().slice(-2);
    const mes = (dataCriacao.getMonth() + 1).toString().padStart(2, '0');
    const sequence = beneficiaria.id.toString().padStart(3, '0').slice(-3);
    return `${ano}${mes}${sequence}`;
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="outline" onClick={() => navigate(`/beneficiarias/${id}`)}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Voltar
          </Button>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Target className="h-6 w-6" />
              Plano de Ação Individual
            </h1>
            {beneficiaria && (
              <p className="text-muted-foreground">
                {beneficiaria.nome_completo} • CPF: {beneficiaria.cpf} • PAEDI: {generatePAEDI(beneficiaria)}
              </p>
            )}
          </div>
        </div>

        {carregandoPlano && (
          <Card>
            <CardContent className="py-4 text-sm text-muted-foreground">
              Carregando plano de ação existente...
            </CardContent>
          </Card>
        )}

        {planoError && (
          <Card>
            <CardContent className="py-4 text-sm text-destructive">
              {planoError}
            </CardContent>
          </Card>
        )}

        {/* Tabs */}
        <div className="flex space-x-1 bg-muted p-1 rounded-lg">
          <Button
            variant={activeTab === 'planejamento' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('planejamento')}
            className="flex-1"
          >
            <Target className="h-4 w-4 mr-2" />
            Planejamento
          </Button>
          <Button
            variant={activeTab === 'acoes' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('acoes')}
            className="flex-1"
          >
            <CheckCircle className="h-4 w-4 mr-2" />
            Ações
          </Button>
          <Button
            variant={activeTab === 'monitoramento' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('monitoramento')}
            className="flex-1"
          >
            <TrendingUp className="h-4 w-4 mr-2" />
            Monitoramento
          </Button>
        </div>

        {/* Planejamento */}
        {activeTab === 'planejamento' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Informações Gerais</CardTitle>
                <CardDescription>
                  Dados básicos do plano de ação
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="titulo">Título do Plano de Ação</Label>
                  <Input
                    id="titulo"
                    placeholder="Ex: Plano de Empoderamento e Autonomia Financeira"
                    value={planoData.titulo || ''}
                    onChange={(e) => setPlanoData({...planoData, titulo: e.target.value})}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="objetivo_geral">Objetivo Geral</Label>
                  <Textarea
                    id="objetivo_geral"
                    placeholder="Descreva o objetivo principal deste plano de ação..."
                    value={planoData.objetivo_geral || ''}
                    onChange={(e) => setPlanoData({...planoData, objetivo_geral: e.target.value})}
                    rows={4}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="data_inicio">Data de Início</Label>
                    <Input
                      id="data_inicio"
                      type="date"
                      value={planoData.data_inicio || ''}
                      onChange={(e) => setPlanoData({...planoData, data_inicio: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="data_prevista">Data Prevista de Conclusão</Label>
                    <Input
                      id="data_prevista"
                      type="date"
                      value={planoData.data_prevista_conclusao || ''}
                      onChange={(e) => setPlanoData({...planoData, data_prevista_conclusao: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profissional">Profissional Responsável</Label>
                    <Input
                      id="profissional"
                      placeholder="Nome do profissional"
                      value={planoData.profissional_responsavel || ''}
                      onChange={(e) => setPlanoData({...planoData, profissional_responsavel: e.target.value})}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Diagnóstico e Resultados Esperados</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="situacao_atual">Situação Atual</Label>
                  <Textarea
                    id="situacao_atual"
                    placeholder="Descreva a situação atual da beneficiária..."
                    value={planoData.situacao_atual || ''}
                    onChange={(e) => setPlanoData({...planoData, situacao_atual: e.target.value})}
                    rows={4}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="resultados_esperados">Resultados Esperados</Label>
                  <Textarea
                    id="resultados_esperados"
                    placeholder="Descreva os resultados que se espera alcançar com este plano..."
                    value={planoData.resultados_esperados || ''}
                    onChange={(e) => setPlanoData({...planoData, resultados_esperados: e.target.value})}
                    rows={4}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Equipe e Participação</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="equipe_envolvida">Equipe Envolvida</Label>
                  <Textarea
                    id="equipe_envolvida"
                    placeholder="Liste os profissionais e pessoas envolvidas na execução do plano..."
                    value={planoData.equipe_envolvida || ''}
                    onChange={(e) => setPlanoData({...planoData, equipe_envolvida: e.target.value})}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="participacao_beneficiaria">Participação da Beneficiária</Label>
                  <Textarea
                    id="participacao_beneficiaria"
                    placeholder="Descreva como a beneficiária participará da execução do plano..."
                    value={planoData.participacao_beneficiaria || ''}
                    onChange={(e) => setPlanoData({...planoData, participacao_beneficiaria: e.target.value})}
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Ações */}
        {activeTab === 'acoes' && (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Ações do Plano</CardTitle>
                  <CardDescription>
                    Defina as ações específicas para alcançar os objetivos
                  </CardDescription>
                </div>
                <Button onClick={adicionarAcao} className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Adicionar Ação
                </Button>
              </CardHeader>
              <CardContent>
                {(planoData.acoes || []).length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhuma ação adicionada ainda. Clique em "Adicionar Ação" para começar.
                  </p>
                ) : (
                  <div className="space-y-6">
                    {(planoData.acoes || []).map((acao, index) => (
                      <Card key={index} className={`${getPrioridadeColor(acao.prioridade)}`}>
                        <CardHeader className="flex flex-row items-center justify-between">
                          <CardTitle className="text-lg">Ação {index + 1}</CardTitle>
                          <div className="flex items-center gap-2">
                            <Select
                              value={acao.prioridade}
                              onValueChange={(value) => updateAcao(index, 'prioridade', value)}
                            >
                              <SelectTrigger className="w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="baixa">Baixa</SelectItem>
                                <SelectItem value="media">Média</SelectItem>
                                <SelectItem value="alta">Alta</SelectItem>
                              </SelectContent>
                            </Select>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => removerAcao(index)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="space-y-2">
                            <Label>Descrição da Ação</Label>
                            <Textarea
                              placeholder="Descreva detalhadamente a ação a ser executada..."
                              value={acao.descricao}
                              onChange={(e) => updateAcao(index, 'descricao', e.target.value)}
                              rows={3}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>Objetivo Específico</Label>
                            <Textarea
                              placeholder="Qual é o objetivo específico desta ação?"
                              value={acao.objetivo_especifico}
                              onChange={(e) => updateAcao(index, 'objetivo_especifico', e.target.value)}
                              rows={2}
                            />
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-2">
                              <Label>Prazo</Label>
                              <Input
                                type="date"
                                value={acao.prazo}
                                onChange={(e) => updateAcao(index, 'prazo', e.target.value)}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Responsável</Label>
                              <Input
                                placeholder="Quem será responsável?"
                                value={acao.responsavel}
                                onChange={(e) => updateAcao(index, 'responsavel', e.target.value)}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Status</Label>
                              <Select
                                value={acao.status}
                                onValueChange={(value) => updateAcao(index, 'status', value)}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="pendente">Pendente</SelectItem>
                                  <SelectItem value="em_andamento">Em Andamento</SelectItem>
                                  <SelectItem value="concluida">Concluída</SelectItem>
                                  <SelectItem value="cancelada">Cancelada</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <Label>Recursos Necessários</Label>
                            <Textarea
                              placeholder="Que recursos são necessários para executar esta ação?"
                              value={acao.recursos_necessarios}
                              onChange={(e) => updateAcao(index, 'recursos_necessarios', e.target.value)}
                              rows={2}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>Indicadores de Sucesso</Label>
                            <Textarea
                              placeholder="Como saberemos que esta ação foi bem-sucedida?"
                              value={acao.indicadores_sucesso}
                              onChange={(e) => updateAcao(index, 'indicadores_sucesso', e.target.value)}
                              rows={2}
                            />
                          </div>

                          <div className="space-y-2">
                            <Label>Observações</Label>
                            <Textarea
                              placeholder="Observações adicionais sobre esta ação..."
                              value={acao.observacoes}
                              onChange={(e) => updateAcao(index, 'observacoes', e.target.value)}
                              rows={2}
                            />
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Monitoramento */}
        {activeTab === 'monitoramento' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Sistema de Monitoramento</CardTitle>
                <CardDescription>
                  Defina como o plano será monitorado e avaliado
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="frequencia">Frequência de Monitoramento</Label>
                    <Select
                      value={planoData.frequencia_monitoramento || 'mensal'}
                      onValueChange={(value: any) => setPlanoData({...planoData, frequencia_monitoramento: value})}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="semanal">Semanal</SelectItem>
                        <SelectItem value="quinzenal">Quinzenal</SelectItem>
                        <SelectItem value="mensal">Mensal</SelectItem>
                        <SelectItem value="bimestral">Bimestral</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="data_proxima_revisao">Próxima Revisão</Label>
                    <Input
                      id="data_proxima_revisao"
                      type="date"
                      value={planoData.data_proxima_revisao || ''}
                      onChange={(e) => setPlanoData({...planoData, data_proxima_revisao: e.target.value})}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="criterios_avaliacao">Critérios de Avaliação</Label>
                  <Textarea
                    id="criterios_avaliacao"
                    placeholder="Descreva os critérios que serão utilizados para avaliar o progresso..."
                    value={planoData.criterios_avaliacao || ''}
                    onChange={(e) => setPlanoData({...planoData, criterios_avaliacao: e.target.value})}
                    rows={4}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="indicadores_gerais">Indicadores Gerais de Sucesso</Label>
                  <Textarea
                    id="indicadores_gerais"
                    placeholder="Liste os indicadores gerais que demonstrarão o sucesso do plano..."
                    value={planoData.indicadores_gerais || ''}
                    onChange={(e) => setPlanoData({...planoData, indicadores_gerais: e.target.value})}
                    rows={4}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Observações e Revisões</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="observacoes_gerais">Observações Gerais</Label>
                  <Textarea
                    id="observacoes_gerais"
                    placeholder="Observações gerais sobre o plano de ação..."
                    value={planoData.observacoes_gerais || ''}
                    onChange={(e) => setPlanoData({...planoData, observacoes_gerais: e.target.value})}
                    rows={4}
                  />
                </div>

                <div className="flex items-start space-x-3 p-4 bg-muted rounded-lg">
                  <Checkbox
                    id="revisao_necessaria"
                    checked={planoData.revisao_necessaria}
                    onCheckedChange={(checked) => setPlanoData({...planoData, revisao_necessaria: !!checked})}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="revisao_necessaria" className="text-sm font-medium">
                      Revisão Necessária
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Marque se este plano necessita de revisão antes da data programada.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button onClick={salvarPlanoAcao} disabled={loading} size="lg">
                    <Target className="h-4 w-4 mr-2" />
                    {loading ? 'Salvando...' : 'Salvar Plano de Ação'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
