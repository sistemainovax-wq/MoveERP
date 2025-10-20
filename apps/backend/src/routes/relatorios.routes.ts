import express from 'express';
import { successResponse, errorResponse } from '../utils/responseFormatter';
import * as auth from '../middleware/auth';
import { pool } from '../config/database';
import { formatArrayDates } from '../utils/dateFormatter';
import { RelatorioService } from '../services/RelatorioService';

const authenticateToken = auth.authenticateToken;
const requireGestor = auth.requireGestor || ((_req: any, _res: any, next: any) => next());

const router = express.Router();
const relatorioService = new RelatorioService();

const toNumber = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeDate = (value: unknown): string | null => {
  if (!value) return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
};

const parseDateRange = (query: any) => {
  const start =
    normalizeDate(query.start_date) ??
    normalizeDate(query.data_inicio) ??
    normalizeDate(query['date_range[start_date]']) ??
    (query.date_range && typeof query.date_range === 'object' ? normalizeDate(query.date_range.start_date) : null);

  const end =
    normalizeDate(query.end_date) ??
    normalizeDate(query.data_fim) ??
    normalizeDate(query['date_range[end_date]']) ??
    (query.date_range && typeof query.date_range === 'object' ? normalizeDate(query.date_range.end_date) : null);

  return { start, end };
};

const buildWhereClause = (baseConditions: string[], column: string, start?: string | null, end?: string | null) => {
  const conditions = [...baseConditions];
  const params: Array<string> = [];

  if (start) {
    params.push(start);
    conditions.push(`${column} >= $${params.length}`);
  }

  if (end) {
    params.push(end);
    conditions.push(`${column} <= $${params.length}`);
  }

  return {
    text: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
};

const normalizeTemplateType = (type?: string | null): string => {
  const key = String(type ?? '').toLowerCase();
  switch (key) {
    case 'dashboard':
    case 'beneficiarias':
    case 'beneficiarias_completo':
      return 'beneficiarias_completo';
    case 'oficinas':
    case 'participacao_oficinas':
      return 'participacao_oficinas';
    case 'produtividade':
    case 'produtividade_equipe':
      return 'produtividade_equipe';
    case 'timeline':
    case 'timeline_atividades':
      return 'timeline_atividades';
    default:
      return key || 'beneficiarias_completo';
  }
};

// Índice de relatórios: GET /relatorios
router.get('/', authenticateToken, async (_req, res) => {
  try {
    res.json(
      successResponse(
        {
          endpoints: [
            '/api/relatorios/dashboard',
            '/api/relatorios/beneficiarias',
            '/api/relatorios/oficinas',
            '/api/relatorios/projetos',
            '/api/relatorios/projetos/:id',
            '/api/relatorios/participacao',
            '/api/relatorios/consolidado',
            '/api/relatorios/regional',
            '/api/relatorios/formularios/tipo/:tipo',
            '/api/relatorios/templates',
            '/api/relatorios/export/:id',
          ],
        },
        'Índice de relatórios'
      )
    );
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao listar relatórios'));
  }
});

// Dashboard consolidado
router.get('/dashboard', authenticateToken, auth.authorize('relatorios.consolidado.gerar'), async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);

    const beneficiariasWhere = buildWhereClause(['deleted_at IS NULL'], 'created_at', start, end);
    const beneficiariasStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status ILIKE 'ativa')::int AS ativas,
          COUNT(*) FILTER (WHERE status ILIKE 'inativa')::int AS inativas
        FROM beneficiarias
        ${beneficiariasWhere.text}
      `,
      beneficiariasWhere.params
    );

    const projetosWhere = buildWhereClause(['ativo = true'], 'data_inicio', start, end);
    const projetosStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status ILIKE 'concluido')::int AS concluidos
        FROM projetos
        ${projetosWhere.text}
      `,
      projetosWhere.params
    );

    const oficinasWhere = buildWhereClause(['ativo = true'], 'data_inicio', start, end);
    const oficinasStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status ILIKE 'concluida')::int AS concluidas
        FROM oficinas
        ${oficinasWhere.text}
      `,
      oficinasWhere.params
    );

    const formulariosWhere = buildWhereClause([], 'created_at', start, end);
    const formulariosStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status ILIKE 'completo')::int AS completos
        FROM formularios
        ${formulariosWhere.text}
      `,
      formulariosWhere.params
    );

    const participacoesWhere = buildWhereClause(['ativo = true'], 'data_inscricao', start, end);
    const participacoesStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(DISTINCT beneficiaria_id)::int AS beneficiarias_ativas
        FROM participacoes
        ${participacoesWhere.text}
      `,
      participacoesWhere.params
    );

    const satisfacaoWhere = buildWhereClause([], 'created_at', start, end);
    const satisfacaoStats = await pool.query(
      `
        SELECT
          AVG((dados->>'satisfacao')::numeric) AS media
        FROM formularios
        WHERE (dados->>'satisfacao') ~ '^[0-9]+(\\.[0-9]+)?$'
        ${satisfacaoWhere.text ? `AND ${satisfacaoWhere.text.replace('WHERE ', '')}` : ''}
      `,
      satisfacaoWhere.params
    );

    const totalBeneficiarias = toNumber(beneficiariasStats.rows[0]?.total);
    const activeBeneficiarias = toNumber(beneficiariasStats.rows[0]?.ativas);
    const totalProjects = toNumber(projetosStats.rows[0]?.total);
    const completedProjects = toNumber(projetosStats.rows[0]?.concluidos);
    const totalActivities = toNumber(oficinasStats.rows[0]?.total);
    const completedActivities = toNumber(oficinasStats.rows[0]?.concluidas);
    const totalForms = toNumber(formulariosStats.rows[0]?.total);
    const totalResponses = toNumber(formulariosStats.rows[0]?.completos);
    const activeParticipants = toNumber(participacoesStats.rows[0]?.beneficiarias_ativas);
    const avgSatisfaction = Number.parseFloat(String(satisfacaoStats.rows[0]?.media ?? 0)) || 0;

    const engagementRate =
      totalBeneficiarias > 0 ? Math.round((activeParticipants / totalBeneficiarias) * 100) : 0;

    res.json(
      successResponse(
        {
          total_beneficiarias: totalBeneficiarias,
          active_beneficiarias: activeBeneficiarias,
          total_projects: totalProjects,
          active_projects: totalProjects - completedProjects,
          total_activities: totalActivities,
          completed_activities: completedActivities,
          total_forms: totalForms,
          total_responses: totalResponses,
          engagement_rate: engagementRate,
          avg_satisfaction: Number(avgSatisfaction.toFixed(2)),
        },
        'Métricas consolidadas'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar métricas do dashboard:', error);
    res.status(500).json(errorResponse('Erro ao gerar métricas do dashboard'));
  }
});

// Relatório de beneficiárias (resumo geral)
router.get('/beneficiarias', authenticateToken, auth.authorize('relatorios.beneficiarias.gerar'), async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);

    const statsWhere = buildWhereClause(['deleted_at IS NULL'], 'created_at', start, end);
    const stats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total_beneficiarias,
          COUNT(*) FILTER (WHERE status ILIKE 'ativa')::int AS ativas,
          COUNT(*) FILTER (WHERE status ILIKE 'inativa')::int AS inativas,
          AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, data_nascimento))) AS media_idade,
          MODE() WITHIN GROUP (ORDER BY escolaridade) AS escolaridade_predominante
        FROM beneficiarias
        ${statsWhere.text}
      `,
      statsWhere.params
    );

    const cidadesWhere = buildWhereClause(['deleted_at IS NULL'], 'created_at', start, end);
    const cidades = await pool.query(
      `
        SELECT
          COALESCE(NULLIF(TRIM(SPLIT_PART(endereco, ',', GREATEST(array_length(regexp_split_to_array(endereco, ','), 1), 1))), ''), 'Não informado') AS cidade,
          COUNT(*)::int AS total
        FROM beneficiarias
        ${cidadesWhere.text}
        GROUP BY cidade
        ORDER BY total DESC
        LIMIT 10
      `,
      cidadesWhere.params
    );

    const total = toNumber(stats.rows[0]?.total_beneficiarias);
    const ativas = toNumber(stats.rows[0]?.ativas);
    const inativas = toNumber(stats.rows[0]?.inativas);

    res.json(
      successResponse(
        {
          total_beneficiarias: total,
          ativas,
          inativas,
          pendentes: Math.max(total - (ativas + inativas), 0),
          media_idade: Number.parseFloat(String(stats.rows[0]?.media_idade ?? 0)) || 0,
          escolaridade_predominante: stats.rows[0]?.escolaridade_predominante ?? null,
          total_cidades: cidades.rows.length,
          cidades: cidades.rows,
        },
        'Relatório de beneficiárias gerado com sucesso'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar relatório de beneficiárias:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório de beneficiárias'));
  }
});

// Relatório de oficinas
router.get('/oficinas', authenticateToken, auth.authorize('relatorios.oficinas.gerar'), async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);

    const oficinasWhere = buildWhereClause(['ativo = true'], 'data_inicio', start, end);
    const oficinasStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total_oficinas,
          COUNT(*) FILTER (WHERE status ILIKE 'concluida')::int AS concluidas,
          COUNT(*) FILTER (WHERE status ILIKE 'em_andamento')::int AS em_andamento,
          COUNT(*) FILTER (WHERE status ILIKE 'planejamento' OR status ILIKE 'planejada')::int AS planejadas,
          COUNT(*) FILTER (WHERE status ILIKE 'cancelada')::int AS canceladas,
          COALESCE(AVG(NULLIF(vagas_total, 0)), 0) AS media_vagas
        FROM oficinas
        ${oficinasWhere.text}
      `,
      oficinasWhere.params
    );

    const presencasWhere = buildWhereClause([], 'data_registro', start, end);
    const presencasStats = await pool.query(
      `
        SELECT
          COUNT(DISTINCT beneficiaria_id)::int AS total_participantes
        FROM oficina_presencas
        ${presencasWhere.text}
      `,
      presencasWhere.params
    );

    const popularesWhere = buildWhereClause(['o.ativo = true'], 'o.data_inicio', start, end);
    const oficinasPopulares = await pool.query(
      `
        SELECT
          o.id,
          o.nome,
          COALESCE(COUNT(DISTINCT op.beneficiaria_id), 0)::int AS total_participantes
        FROM oficinas o
        LEFT JOIN oficina_presencas op ON op.oficina_id = o.id
        ${popularesWhere.text}
        GROUP BY o.id, o.nome
        ORDER BY total_participantes DESC, o.data_inicio DESC NULLS LAST
        LIMIT 5
      `,
      popularesWhere.params
    );

    const totalOficinas = toNumber(oficinasStats.rows[0]?.total_oficinas);
    const mediaVagas = Number.parseFloat(String(oficinasStats.rows[0]?.media_vagas ?? 0)) || 0;
    const totalParticipantes = toNumber(presencasStats.rows[0]?.total_participantes);
    const taxaOcupacao =
      totalOficinas > 0 && mediaVagas > 0
        ? Math.round((totalParticipantes / (totalOficinas * mediaVagas)) * 100)
        : 0;

    res.json(
      successResponse(
        {
          ...oficinasStats.rows[0],
          total_participantes: totalParticipantes,
          taxa_ocupacao: taxaOcupacao,
          oficinas_populares: oficinasPopulares.rows,
        },
        'Relatório de oficinas gerado com sucesso'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar relatório de oficinas:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório de oficinas'));
  }
});

// Relatório de projetos (panorama)
router.get('/projetos', authenticateToken, auth.authorize('projetos.relatorio.gerar'), async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);

    const projetosWhere = buildWhereClause(['ativo = true'], 'data_inicio', start, end);
    const projetosStats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total_projetos,
          COUNT(*) FILTER (WHERE status ILIKE 'concluido')::int AS concluidos,
          COUNT(*) FILTER (WHERE status ILIKE 'em_andamento')::int AS em_andamento,
          COUNT(*) FILTER (WHERE status ILIKE 'planejamento')::int AS em_planejamento,
          COALESCE(SUM(orcamento), 0)::numeric AS orcamento_total,
          COALESCE(AVG(orcamento), 0)::numeric AS orcamento_medio
        FROM projetos
        ${projetosWhere.text}
      `,
      projetosWhere.params
    );

    const oficinasVinculadasConditions = ['p.ativo = true'];
    const oficinasParams: string[] = [];
    if (start) {
      oficinasParams.push(start);
      oficinasVinculadasConditions.push(`p.data_inicio >= $${oficinasParams.length}`);
    }
    if (end) {
      oficinasParams.push(end);
      oficinasVinculadasConditions.push(`p.data_inicio <= $${oficinasParams.length}`);
    }
    const oficinasVinculadasWhere = oficinasVinculadasConditions.length
      ? `WHERE ${oficinasVinculadasConditions.join(' AND ')}`
      : '';
    const oficinasVinculadas = await pool.query(
      `
        SELECT COUNT(DISTINCT o.id)::int AS total
        FROM projetos p
        LEFT JOIN oficinas o ON o.projeto_id = p.id
        ${oficinasVinculadasWhere}
      `,
      oficinasParams
    );

    const beneficiariasConditions = ['p.ativo = true'];
    const beneficiariasParams: string[] = [];
    if (start) {
      beneficiariasParams.push(start);
      beneficiariasConditions.push(`pa.data_inscricao >= $${beneficiariasParams.length}`);
    }
    if (end) {
      beneficiariasParams.push(end);
      beneficiariasConditions.push(`pa.data_inscricao <= $${beneficiariasParams.length}`);
    }
    const beneficiariasWhere = beneficiariasConditions.length
      ? `WHERE ${beneficiariasConditions.join(' AND ')}`
      : '';
    const beneficiariasImpactadas = await pool.query(
      `
        SELECT COUNT(DISTINCT pa.beneficiaria_id)::int AS total
        FROM participacoes pa
        JOIN projetos p ON p.id = pa.projeto_id
        ${beneficiariasWhere}
      `,
      beneficiariasParams
    );

    res.json(
      successResponse(
        {
          ...projetosStats.rows[0],
          orcamento_total: Number(projetosStats.rows[0]?.orcamento_total ?? 0),
          orcamento_medio: Number(projetosStats.rows[0]?.orcamento_medio ?? 0),
          total_oficinas_vinculadas: toNumber(oficinasVinculadas.rows[0]?.total),
          total_beneficiarias_impactadas: toNumber(beneficiariasImpactadas.rows[0]?.total),
        },
        'Relatório de projetos gerado com sucesso'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar relatório de projetos:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório de projetos'));
  }
});

// Relatório específico de um projeto
router.get('/projetos/:id', authenticateToken, auth.authorize('projetos.relatorio.gerar'), async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (Number.isNaN(projectId)) {
      res.status(400).json(errorResponse('ID de projeto inválido'));
      return;
    }

    const projeto = await pool.query('SELECT * FROM projetos WHERE id = $1', [projectId]);
    if (projeto.rowCount === 0) {
      res.status(404).json(errorResponse('Projeto não encontrado'));
      return;
    }

    const participantes = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total_participacoes,
          COUNT(DISTINCT beneficiaria_id)::int AS participantes_unicos,
          COUNT(*) FILTER (WHERE status ILIKE 'concluida')::int AS concluidas,
          COUNT(*) FILTER (WHERE status ILIKE 'inscrita' OR status ILIKE 'em_andamento')::int AS ativas,
          AVG(NULLIF(presenca_percentual, 0)) AS media_presenca
        FROM participacoes
        WHERE projeto_id = $1
      `,
      [projectId]
    );

    const oficinas = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status ILIKE 'concluida')::int AS concluidas
        FROM oficinas
        WHERE projeto_id = $1
      `,
      [projectId]
    );

    const satisfacao = await pool.query(
      `
        SELECT AVG((dados->>'satisfacao')::numeric) AS media
        FROM formularios
        WHERE (dados->>'satisfacao') ~ '^[0-9]+(\\.[0-9]+)?$'
          AND dados->>'projeto_id' = $1::text
      `,
      [projectId]
    );

    const totalParticipantes = toNumber(participantes.rows[0]?.participantes_unicos);
    const ativas = toNumber(participantes.rows[0]?.ativas);
    const concluidas = toNumber(participantes.rows[0]?.concluidas);
    const desistentes = Math.max(
      toNumber(participantes.rows[0]?.total_participacoes) - (ativas + concluidas),
      0
    );

    const engagementRate = totalParticipantes > 0 ? Math.round((ativas / totalParticipantes) * 100) : 0;
    const attendanceRate = Number.parseFloat(String(participantes.rows[0]?.media_presenca ?? 0)) || 0;
    const satisfactionScore = Number.parseFloat(String(satisfacao.rows[0]?.media ?? 0)) || 0;

    res.json(
      successResponse(
        {
          project_id: projectId,
          total_participants: totalParticipantes,
          active_participants: ativas,
          total_activities: toNumber(oficinas.rows[0]?.total),
          completed_activities: toNumber(oficinas.rows[0]?.concluidas),
          engagement_rate: engagementRate,
          attendance_rate: Number(attendanceRate.toFixed(2)),
          satisfaction_score: Number(satisfactionScore.toFixed(2)),
          dropouts: desistentes,
        },
        'Relatório do projeto gerado com sucesso'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar relatório do projeto:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório do projeto'));
  }
});

// Relatório de participação geral
router.get('/participacao', authenticateToken, auth.authorize('relatorios.participacao.gerar'), async (req, res) => {
  try {
    const { start, end } = parseDateRange(req.query);
    const participacoesWhere = buildWhereClause([], 'data_inscricao', start, end);

    const stats = await pool.query(
      `
        SELECT
          COUNT(*)::int AS total_participacoes,
          COUNT(DISTINCT beneficiaria_id)::int AS total_beneficiarias_unicas,
          COUNT(DISTINCT projeto_id)::int AS total_projetos,
          COUNT(*) FILTER (WHERE status ILIKE 'concluida')::int AS concluidas,
          COUNT(*) FILTER (WHERE status ILIKE 'inscrita' OR status ILIKE 'em_andamento')::int AS em_andamento,
          COUNT(*) FILTER (WHERE status ILIKE 'desistente')::int AS desistentes,
          AVG(NULLIF(presenca_percentual, 0)) AS media_presenca
        FROM participacoes
        ${participacoesWhere.text}
      `,
      participacoesWhere.params
    );

    const concluidas = toNumber(stats.rows[0]?.concluidas);
    const desistentes = toNumber(stats.rows[0]?.desistentes);
    const taxaRetencao =
      concluidas + desistentes > 0 ? Number(((concluidas / (concluidas + desistentes)) * 100).toFixed(2)) : 0;

    res.json(
      successResponse(
        {
          total_participacoes: toNumber(stats.rows[0]?.total_participacoes),
          total_beneficiarias_unicas: toNumber(stats.rows[0]?.total_beneficiarias_unicas),
          total_projetos: toNumber(stats.rows[0]?.total_projetos),
          participacoes_concluidas: concluidas,
          participacoes_em_andamento: toNumber(stats.rows[0]?.em_andamento),
          participacoes_desistentes: desistentes,
          media_frequencia: Number.parseFloat(String(stats.rows[0]?.media_presenca ?? 0)) || 0,
          taxa_retencao: taxaRetencao,
        },
        'Relatório de participação gerado com sucesso'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar relatório de participação:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório de participação'));
  }
});

// Relatório consolidado
router.get('/consolidado', authenticateToken, auth.authorize('relatorios.consolidado.gerar'), async (req, res) => {
  try {
    const periodo = String(req.query.periodo || 'mensal').toLowerCase();

    let truncExpression = "date_trunc('month', created_at)";
    if (periodo === 'semanal') {
      truncExpression = "date_trunc('week', created_at)";
    } else if (periodo === 'anual') {
      truncExpression = "date_trunc('year', created_at)";
    }

    const beneficiariasPorPeriodo = await pool.query(
      `
        SELECT ${truncExpression} AS periodo, COUNT(*)::int AS novas_beneficiarias
        FROM beneficiarias
        WHERE deleted_at IS NULL
        GROUP BY periodo
        ORDER BY periodo DESC
        LIMIT 12
      `
    );

    const oficinasPorPeriodo = await pool.query(
      `
        SELECT date_trunc('month', data_inicio) AS periodo, COUNT(*)::int AS novas_oficinas
        FROM oficinas
        WHERE ativo = true
        GROUP BY periodo
        ORDER BY periodo DESC
        LIMIT 12
      `
    );

    const kpis = await pool.query(
      `
        SELECT
          (SELECT COUNT(*) FROM beneficiarias WHERE deleted_at IS NULL) AS total_beneficiarias,
          (SELECT COUNT(*) FROM oficinas WHERE ativo = true) AS total_oficinas,
          (SELECT COUNT(*) FROM projetos WHERE ativo = true) AS total_projetos,
          (SELECT COUNT(*) FROM participacoes) AS total_participacoes
      `
    );

    res.json(
      successResponse(
        {
          kpis: kpis.rows[0],
          beneficiarias_por_periodo: formatArrayDates(beneficiariasPorPeriodo.rows, ['periodo']),
          oficinas_por_periodo: formatArrayDates(oficinasPorPeriodo.rows, ['periodo']),
        },
        'Relatório consolidado gerado com sucesso'
      )
    );
  } catch (error) {
    console.error('Erro ao gerar relatório consolidado:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório consolidado'));
  }
});

// Relatório regional
router.get('/regional', authenticateToken, auth.authorize('relatorios.consolidado.gerar'), async (_req, res) => {
  try {
    const regional = await pool.query(
      `
        SELECT
          COALESCE(NULLIF(TRIM(split_part(endereco, ',', GREATEST(array_length(regexp_split_to_array(endereco, ','), 1), 1))), ''), 'Não informado') AS region,
          COUNT(*)::int AS total_beneficiarias,
          COUNT(DISTINCT pa.projeto_id)::int AS active_projects,
          COUNT(DISTINCT pa.beneficiaria_id)::int AS beneficiarias_engajadas
        FROM beneficiarias b
        LEFT JOIN participacoes pa ON pa.beneficiaria_id = b.id AND pa.ativo = true
        WHERE b.deleted_at IS NULL
        GROUP BY region
        ORDER BY total_beneficiarias DESC
      `
    );

    const data = regional.rows.map((row) => {
      const engagementRate =
        toNumber(row.beneficiarias_engajadas) > 0
          ? Math.min(100, Math.round((toNumber(row.beneficiarias_engajadas) / toNumber(row.total_beneficiarias)) * 100))
          : 0;
      const impactScore = Number((engagementRate * 0.6 + toNumber(row.active_projects) * 5).toFixed(2));

      return {
        region: row.region,
        total_beneficiarias: toNumber(row.total_beneficiarias),
        active_projects: toNumber(row.active_projects),
        engagement_rate: engagementRate,
        impact_score: impactScore,
      };
    });

    res.json(successResponse(data, 'Relatório regional gerado com sucesso'));
  } catch (error) {
    console.error('Erro ao gerar relatório regional:', error);
    res.status(500).json(errorResponse('Erro ao gerar relatório regional'));
  }
});

// Relatório de formulário por tipo
router.get(
  '/formularios/tipo/:tipo',
  authenticateToken,
  auth.authorize('relatorios.consolidado.gerar'),
  async (req, res) => {
    try {
      const tipo = String(req.params.tipo || '').trim();
      if (!tipo) {
        res.status(400).json(errorResponse('Tipo de formulário não informado'));
        return;
      }

      const totalRespostas = await pool.query(
        `
          SELECT
            COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status ILIKE 'completo')::int AS completos,
            AVG(EXTRACT(EPOCH FROM (updated_at - created_at))) AS tempo_medio
          FROM formularios
          WHERE tipo = $1
        `,
        [tipo]
      );

      const distribuicaoQuestoes = await pool.query(
        `
          SELECT
            campo,
            COUNT(*)::int AS respostas
          FROM (
            SELECT
              key AS campo
            FROM formularios,
            LATERAL jsonb_each_text(dados)
            WHERE tipo = $1
          ) AS campos
          GROUP BY campo
          ORDER BY respostas DESC
        `,
        [tipo]
      );

      const total = toNumber(totalRespostas.rows[0]?.total);
      const completos = toNumber(totalRespostas.rows[0]?.completos);
      const completionRate = total > 0 ? Number(((completos / total) * 100).toFixed(2)) : 0;
      const abandonmentRate = Number((100 - completionRate).toFixed(2));
      const avgTimeSeconds = Number.parseFloat(String(totalRespostas.rows[0]?.tempo_medio ?? 0)) || 0;
      const avgMinutes = Number((avgTimeSeconds / 60).toFixed(2));

      const responseRateByQuestion: Record<string, number> = {};
      distribuicaoQuestoes.rows.forEach((row) => {
        responseRateByQuestion[row.campo] = total > 0 ? Number(((toNumber(row.respostas) / total) * 100).toFixed(2)) : 0;
      });

      res.json(
        successResponse(
          {
            form_id: tipo,
            total_responses: total,
            completion_rate: completionRate,
            avg_time_to_complete: avgMinutes,
            response_rate_by_question: responseRateByQuestion,
            abandonment_rate: abandonmentRate,
          },
          'Relatório de formulário gerado com sucesso'
        )
      );
    } catch (error) {
      console.error('Erro ao gerar relatório do formulário:', error);
      res.status(500).json(errorResponse('Erro ao gerar relatório do formulário'));
    }
  }
);

// ========== TEMPLATES DE RELATÓRIO ==========

// GET /relatorios/templates - listar templates
router.get('/templates', authenticateToken, requireGestor, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query('SELECT * FROM report_templates ORDER BY updated_at DESC');
    res.json(successResponse(result.rows));
  } catch (error) {
    console.error('Erro ao listar templates:', error);
    res.status(500).json(errorResponse('Erro ao listar templates'));
  }
});

// POST /relatorios/templates - criar template
router.post('/templates', authenticateToken, requireGestor, async (req, res): Promise<void> => {
  try {
    const { name, description, type = 'beneficiarias_completo', metrics = [], filters = {}, schedule = {} } =
      req.body || {};

    if (!name || typeof name !== 'string') {
      res.status(400).json(errorResponse('Campo "name" é obrigatório'));
      return;
    }

    const result = await pool.query(
      `INSERT INTO report_templates (name, description, type, metrics, filters, schedule)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb)
       RETURNING *`,
      [name, description || null, type, JSON.stringify(metrics ?? []), JSON.stringify(filters ?? {}), JSON.stringify(schedule ?? {})]
    );

    res.status(201).json(successResponse(result.rows[0]));
  } catch (error) {
    console.error('Erro ao criar template:', error);
    res.status(500).json(errorResponse('Erro ao criar template'));
  }
});

// PUT /relatorios/templates/:id - atualizar template
router.put('/templates/:id', authenticateToken, requireGestor, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const { name, description, type, metrics, filters, schedule } = req.body || {};

    const result = await pool.query(
      `UPDATE report_templates 
       SET 
         name = COALESCE($2, name),
         description = COALESCE($3, description),
         type = COALESCE($4, type),
         metrics = COALESCE($5::jsonb, metrics),
         filters = COALESCE($6::jsonb, filters),
         schedule = COALESCE($7::jsonb, schedule),
         updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, name || null, description || null, type || null, metrics ? JSON.stringify(metrics) : null, filters ? JSON.stringify(filters) : null, schedule ? JSON.stringify(schedule) : null]
    );

    if (result.rowCount === 0) {
      res.status(404).json(errorResponse('Template não encontrado'));
      return;
    }

    res.json(successResponse(result.rows[0]));
  } catch (error) {
    console.error('Erro ao atualizar template:', error);
    res.status(500).json(errorResponse('Erro ao atualizar template'));
  }
});

// DELETE /relatorios/templates/:id - remover template
router.delete('/templates/:id', authenticateToken, requireGestor, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const result = await pool.query('DELETE FROM report_templates WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      res.status(404).json(errorResponse('Template não encontrado'));
      return;
    }
    res.json(successResponse({ message: 'Template removido' }));
  } catch (error) {
    console.error('Erro ao remover template:', error);
    res.status(500).json(errorResponse('Erro ao remover template'));
  }
});

// POST /relatorios/export/:id - exportar relatório a partir do template
router.post('/export/:id', authenticateToken, requireGestor, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const { format = 'pdf', options = {} } = req.body || {};

    const tpl = await pool.query('SELECT * FROM report_templates WHERE id = $1', [id]);
    if (tpl.rowCount === 0) {
      res.status(404).json(errorResponse('Template não encontrado'));
      return;
    }

    const template = tpl.rows[0];
    const templateKey = normalizeTemplateType(template.type);
    const exportFormat = String(format || 'pdf').toLowerCase();
    const filters = {
      ...(template.filters ?? {}),
      ...(options.filters ?? {}),
    };

    const report = await relatorioService.generateReport({
      template: templateKey,
      filters,
      format: exportFormat === 'xlsx' ? 'excel' : exportFormat === 'csv' ? 'csv' : 'pdf',
      compress: Boolean(options.compress),
    });

    res.setHeader('Content-Type', report.mimeType);
    if (report.contentEncoding) {
      res.setHeader('Content-Encoding', report.contentEncoding);
    }
    res.setHeader('Content-Disposition', `attachment; filename="${report.fileName}"`);
    res.send(report.data);
  } catch (error) {
    console.error('Erro ao exportar relatório:', error);
    res.status(500).json(errorResponse('Erro ao exportar relatório'));
  }
});

export default router;
