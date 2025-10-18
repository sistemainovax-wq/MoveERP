import { Router } from 'express';
import { authenticateToken, type AuthenticatedRequest } from '../middleware/auth';
import { pool } from '../config/database';
import { successResponse, errorResponse } from '../utils/responseFormatter';
import { validateRequest } from '../middleware/validationMiddleware';
import { z } from 'zod';
import { renderFormPdf, renderAnamnesePdf, renderFichaEvolucaoPdf, renderTermosPdf, renderVisaoHolisticaPdf } from '../services/formsExport.service';

type TermoConsentimentoRow = {
  id: number;
  beneficiaria_id: number;
  dados: Record<string, any> | null;
  created_at: string;
  revogado_em?: string | null;
  revogado_por?: number | null;
  revogacao_motivo?: string | null;
  tipo?: string | null;
  versao_texto?: string | null;
  decisao?: string | null;
  base_legal?: string | null;
  evidencia?: Record<string, any> | null;
};

const sanitizeMetadataValue = (value: unknown) => {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  return value;
};

const formatTermoConsentimento = (row: TermoConsentimentoRow) => {
  const dados = (row?.dados || {}) as Record<string, any>;
  const tipoTermo = sanitizeMetadataValue(dados.tipo_termo ?? row.tipo ?? dados.tipo);
  const versaoTexto = sanitizeMetadataValue(dados.versao_texto ?? dados.versao ?? row.versao_texto);
  const decisao = sanitizeMetadataValue(row.decisao);
  const baseLegal = sanitizeMetadataValue(dados.base_legal ?? row.base_legal);
  const evidencia = (row.evidencia || {}) as Record<string, any>;

  return {
    ...dados,
    id: row.id,
    beneficiaria_id: row.beneficiaria_id,
    created_at: row.created_at,
    revogado_em: row.revogado_em ?? null,
    revogado_por: row.revogado_por ?? null,
    revogacao_motivo: row.revogacao_motivo ?? dados.revogacao_motivo ?? null,
    ativo: !row.revogado_em,
    data_aceite: dados.data_aceite ?? row.created_at,
    tipo_termo: tipoTermo ?? 'lgpd',
    versao_texto: versaoTexto ?? null,
    decisao: decisao ?? (dados.aceito === true ? 'granted' : 'denied'),
    base_legal: baseLegal ?? null,
    evidencia: Object.keys(evidencia).length ? evidencia : null,
  };
};

const resolveClientIp = (req: AuthenticatedRequest): string | null => {
  const forwardedFor = req.headers['x-forwarded-for'];

  if (Array.isArray(forwardedFor) && forwardedFor.length > 0) {
    return forwardedFor[0]?.split(',')[0]?.trim() || null;
  }

  if (typeof forwardedFor === 'string' && forwardedFor.length > 0) {
    return forwardedFor.split(',')[0]?.trim() || null;
  }

  if (typeof req.ip === 'string' && req.ip.length > 0) {
    return req.ip;
  }

  return req.socket?.remoteAddress ?? null;
};

const buildTermoEvidencia = (
  req: AuthenticatedRequest,
  dados: Record<string, any>,
  body: Record<string, any>
) => {
  const assinatura = sanitizeMetadataValue(body.assinatura ?? dados.assinatura);
  const ip = sanitizeMetadataValue(resolveClientIp(req));
  const userAgent = sanitizeMetadataValue(req.get('user-agent'));
  const registro =
    sanitizeMetadataValue(body.data_aceite ?? dados.data_aceite ?? dados.dataAssinatura ?? dados.data ?? null) ||
    new Date().toISOString();

  const evidencia = {
    registrado_em: registro,
    ...(ip ? { ip } : {}),
    ...(userAgent ? { user_agent: userAgent } : {}),
    ...(assinatura ? { assinatura } : {}),
  };

  return evidencia;
};

const resolveTermoTipo = (dados: Record<string, any>, body: Record<string, any>) =>
  sanitizeMetadataValue(body.tipo ?? body.tipo_termo ?? dados.tipo_termo ?? dados.tipo ?? null) ?? 'lgpd';

const resolveTermoVersao = (dados: Record<string, any>, body: Record<string, any>) =>
  sanitizeMetadataValue(body.versao_texto ?? dados.versao_texto ?? dados.versao ?? null) ?? '1.0';

const resolveTermoBaseLegal = (dados: Record<string, any>, body: Record<string, any>) =>
  sanitizeMetadataValue(body.base_legal ?? dados.base_legal ?? null) ?? 'consentimento do titular';

const resolveTermoDecisao = (dados: Record<string, any>, body: Record<string, any>) => {
  const acceptedValue =
    body.aceito ?? body.aceite ?? dados.aceito ?? dados.aceite ?? body.decisao ?? dados.decisao ?? null;

  if (acceptedValue === null || typeof acceptedValue === 'undefined') {
    return undefined;
  }

  if (typeof acceptedValue === 'string') {
    return acceptedValue.toLowerCase() === 'true' || acceptedValue.toLowerCase() === 'granted' ? 'granted' : 'denied';
  }

  return acceptedValue === true ? 'granted' : 'denied';
};

const extractTermoDados = (body: Record<string, any>) => {
  const payload = body?.dados;

  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    return payload as Record<string, any>;
  }

  const {
    beneficiaria_id: _beneficiariaId,
    versao_texto: _versaoTexto,
    base_legal: _baseLegal,
    decisao: _decisao,
    assinatura: _assinatura,
    ...rest
  } = body;

  return rest;
};

const router = Router();

const prepareJsonUpdate = (hasField: boolean, value: unknown) => {
  if (!hasField) {
    return { shouldUpdate: false, payload: null };
  }

  if (value === null) {
    return { shouldUpdate: true, payload: null };
  }

  return { shouldUpdate: true, payload: JSON.stringify(value) };
};

// ANAMNESE SOCIAL
router.post('/anamnese', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { beneficiaria_id, dados } = (req.body ?? {}) as Record<string, any>;
    const createdBy = Number(req.user!.id);
    const result = await pool.query(
      `INSERT INTO anamnese_social (beneficiaria_id, dados, created_by)
       VALUES ($1,$2::jsonb,$3) RETURNING *`,
      [beneficiaria_id, JSON.stringify(dados || {}), createdBy]
    );
    res.status(201).json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao criar anamnese'));
    return;
  }
});

router.get('/anamnese/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT * FROM anamnese_social WHERE id = $1', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Anamnese não encontrada')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter anamnese'));
    return;
  }
});
router.get('/anamnese/:id/pdf', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT id, beneficiaria_id, dados, created_at FROM anamnese_social WHERE id = $1', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Anamnese não encontrada')); return; }
    const pdf = await renderAnamnesePdf(result.rows[0]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="anamnese_${id}.pdf"`);
    res.send(pdf);
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao exportar anamnese'));
    return;
  }
});

router.put('/anamnese/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const body = (req.body ?? {}) as Record<string, any>;
    const hasDados = Object.prototype.hasOwnProperty.call(body, 'dados');
    const { shouldUpdate, payload } = prepareJsonUpdate(hasDados, body.dados);
    const result = await pool.query(
      `UPDATE anamnese_social
         SET dados = CASE
           WHEN $2::boolean = FALSE THEN dados
           WHEN $3::text IS NULL THEN NULL
           ELSE $3::jsonb
         END
       WHERE id = $1
       RETURNING *`,
      [id, shouldUpdate, payload]
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Anamnese não encontrada')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao atualizar anamnese'));
    return;
  }
});

// FICHA DE EVOLUÇÃO
router.post('/ficha-evolucao', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { beneficiaria_id, dados } = (req.body ?? {}) as Record<string, any>;
    const createdBy = Number(req.user!.id);
    const result = await pool.query(
      `INSERT INTO ficha_evolucao (beneficiaria_id, dados, created_by)
       VALUES ($1,$2::jsonb,$3) RETURNING *`,
      [beneficiaria_id, JSON.stringify(dados || {}), createdBy]
    );
    res.status(201).json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao criar ficha de evolução'));
    return;
  }
});

router.get('/ficha-evolucao/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT * FROM ficha_evolucao WHERE id = $1', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Ficha não encontrada')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter ficha'));
    return;
  }
});
router.get('/ficha-evolucao/:id/pdf', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT id, beneficiaria_id, dados, created_at FROM ficha_evolucao WHERE id = $1', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Ficha não encontrada')); return; }
    const pdf = await renderFichaEvolucaoPdf(result.rows[0]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ficha_evolucao_${id}.pdf"`);
    res.send(pdf);
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao exportar ficha'));
    return;
  }
});

router.get('/ficha-evolucao/beneficiaria/:beneficiariaId', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { beneficiariaId } = req.params as any;
    const result = await pool.query('SELECT * FROM ficha_evolucao WHERE beneficiaria_id = $1 ORDER BY created_at DESC', [beneficiariaId]);
    res.json(successResponse(result.rows));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao listar fichas'));
    return;
  }
});

router.put('/ficha-evolucao/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const body = (req.body ?? {}) as Record<string, any>;
    const hasDados = Object.prototype.hasOwnProperty.call(body, 'dados');
    const { shouldUpdate, payload } = prepareJsonUpdate(hasDados, body.dados);
    const result = await pool.query(
      `UPDATE ficha_evolucao
         SET dados = CASE
           WHEN $2::boolean = FALSE THEN dados
           WHEN $3::text IS NULL THEN NULL
           ELSE $3::jsonb
         END
       WHERE id = $1
       RETURNING *`,
      [id, shouldUpdate, payload]
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Ficha não encontrada')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao atualizar ficha'));
    return;
  }
});

// TERMOS DE CONSENTIMENTO
router.post('/termos-consentimento', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const body = (req.body ?? {}) as Record<string, any>;
    const beneficiariaId = Number(body.beneficiaria_id);

    if (!beneficiariaId || Number.isNaN(beneficiariaId)) {
      res.status(400).json(errorResponse('beneficiaria_id é obrigatório para registrar o termo'));
      return;
    }

    const dados = extractTermoDados(body);
    const createdBy = Number(req.user!.id);
    const tipo = resolveTermoTipo(dados, body);
    const versaoTexto = resolveTermoVersao(dados, body);
    const decisao = resolveTermoDecisao(dados, body);
    const baseLegal = resolveTermoBaseLegal(dados, body);
    const evidencia = buildTermoEvidencia(req, dados, body);
    const payloadDados = JSON.stringify(dados || {});
    const payloadEvidencia = JSON.stringify(evidencia || {});
    const result = await pool.query(
      `INSERT INTO termos_consentimento (
          beneficiaria_id,
          dados,
          created_by,
          tipo,
          versao_texto,
          decisao,
          base_legal,
          evidencia
        )
       VALUES ($1,$2::jsonb,$3,$4,$5,$6,$7,$8::jsonb)
       RETURNING id, beneficiaria_id, dados, created_at, revogado_em, revogado_por, revogacao_motivo, tipo, versao_texto, decisao, base_legal, evidencia`,
      [beneficiariaId, payloadDados, createdBy, tipo, versaoTexto, decisao, baseLegal, payloadEvidencia]
    );
    res.status(201).json(successResponse(formatTermoConsentimento(result.rows[0])));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao criar termo'));
    return;
  }
});

router.get('/termos-consentimento/beneficiaria/:beneficiariaId', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { beneficiariaId } = req.params as any;
    const result = await pool.query(
      `SELECT id, beneficiaria_id, dados, created_at, revogado_em, revogado_por, revogacao_motivo,
              tipo, versao_texto, decisao, base_legal, evidencia
         FROM termos_consentimento
        WHERE beneficiaria_id = $1
        ORDER BY created_at DESC`,
      [beneficiariaId]
    );
    const termos = result.rows.map((row) => formatTermoConsentimento(row));
    res.json(successResponse(termos));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao listar termos de consentimento'));
    return;
  }
});

router.get('/termos-consentimento/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query(
      `SELECT id, beneficiaria_id, dados, created_at, revogado_em, revogado_por, revogacao_motivo,
              tipo, versao_texto, decisao, base_legal, evidencia
         FROM termos_consentimento WHERE id = $1`,
      [id]
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Termo não encontrado')); return; }
    res.json(successResponse(formatTermoConsentimento(result.rows[0])));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter termo'));
    return;
  }
});
router.get('/termos-consentimento/:id/pdf', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query(
      `SELECT id, beneficiaria_id, dados, created_at, tipo, versao_texto, decisao, base_legal, evidencia
         FROM termos_consentimento WHERE id = $1`,
      [id]
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Termo não encontrado')); return; }
    const pdf = await renderTermosPdf(result.rows[0]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="termo_${id}.pdf"`);
    res.send(pdf);
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao exportar termo'));
    return;
  }
});

router.patch(
  '/termos-consentimento/:id/revogacao',
  authenticateToken,
  validateRequest(
    z.object({
      params: z.object({ id: z.coerce.number() }),
      body: z.object({ motivo: z.string().max(500).optional() }),
      query: z.any().optional(),
    })
  ),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    try {
      const { id } = req.params as any;
      const { motivo } = (req.body ?? {}) as { motivo?: string };
      const userId = Number(req.user!.id);

      const existente = await pool.query(
        'SELECT id, revogado_em FROM termos_consentimento WHERE id = $1',
        [id]
      );

      if (existente.rowCount === 0) {
        res.status(404).json(errorResponse('Termo não encontrado'));
        return;
      }

      if (existente.rows[0].revogado_em) {
        res.status(400).json(errorResponse('Termo já foi revogado anteriormente'));
        return;
      }

      const motivoLimpo = typeof motivo === 'string' && motivo.trim().length > 0 ? motivo.trim() : null;

      const result = await pool.query(
        `UPDATE termos_consentimento
            SET revogado_em = NOW(),
                revogado_por = $2,
                revogacao_motivo = COALESCE($3, revogacao_motivo)
          WHERE id = $1
          RETURNING id, beneficiaria_id, dados, created_at, revogado_em, revogado_por, revogacao_motivo,
                    tipo, versao_texto, decisao, base_legal, evidencia`,
        [id, userId, motivoLimpo]
      );

      res.json(successResponse(formatTermoConsentimento(result.rows[0]), 'Termo revogado com sucesso'));
      return;
    } catch (error) {
      res.status(500).json(errorResponse('Erro ao revogar termo de consentimento'));
      return;
    }
  }
);

router.put('/termos-consentimento/:id', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const body = (req.body ?? {}) as Record<string, any>;
    const dados = extractTermoDados(body);
    const hasDados = Object.prototype.hasOwnProperty.call(body, 'dados') || (dados && Object.keys(dados).length > 0);
    const { shouldUpdate, payload } = prepareJsonUpdate(hasDados, dados);
    const tipo = resolveTermoTipo(dados, body);
    const versaoTexto = resolveTermoVersao(dados, body);
    const decisao = resolveTermoDecisao(dados, body);
    const baseLegal = resolveTermoBaseLegal(dados, body);
    const shouldRefreshEvidence = Object.prototype.hasOwnProperty.call(body, 'assinatura') ||
      Object.prototype.hasOwnProperty.call(body, 'evidencia');

    let payloadEvidencia: string | null = null;

    if (shouldRefreshEvidence) {
      if (body.evidencia && typeof body.evidencia === 'object') {
        payloadEvidencia = JSON.stringify(body.evidencia);
      } else {
        payloadEvidencia = JSON.stringify(buildTermoEvidencia(req, dados, body));
      }
    }

    const updateQuery = `UPDATE termos_consentimento
          SET dados = CASE
                WHEN $2::boolean = FALSE THEN dados
                WHEN $3::text IS NULL THEN NULL
                ELSE $3::jsonb
              END,
              tipo = $4,
              versao_texto = $5,
              ${typeof decisao === 'undefined' ? '' : 'decisao = $6,'}
              base_legal = $${typeof decisao === 'undefined' ? 6 : 7},
              evidencia = COALESCE($${typeof decisao === 'undefined' ? 7 : 8}::jsonb, evidencia)
        WHERE id = $1
        RETURNING id, beneficiaria_id, dados, created_at, revogado_em, revogado_por, revogacao_motivo,
                  tipo, versao_texto, decisao, base_legal, evidencia`;

    const params = typeof decisao === 'undefined'
      ? [
          id,
          shouldUpdate,
          payload,
          tipo,
          versaoTexto,
          baseLegal,
          payloadEvidencia,
        ]
      : [
          id,
          shouldUpdate,
          payload,
          tipo,
          versaoTexto,
          decisao,
          baseLegal,
          payloadEvidencia,
        ];

    const result = await pool.query(updateQuery, params);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Termo não encontrado')); return; }
    res.json(successResponse(formatTermoConsentimento(result.rows[0])));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao atualizar termo'));
    return;
  }
});

// VISÃO HOLÍSTICA
router.post('/visao-holistica', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { beneficiaria_id, ...dados } = (req.body || {}) as any;
    if (!beneficiaria_id) {
      res.status(400).json(errorResponse('beneficiaria_id é obrigatório'));
      return;
    }

    const createdBy = Number(req.user!.id);
    const result = await pool.query(
      `INSERT INTO visao_holistica (beneficiaria_id, dados, created_by)
       VALUES ($1, $2::jsonb, $3) RETURNING *`,
      [beneficiaria_id, JSON.stringify(dados || {}), createdBy]
    );
    res.status(201).json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao criar visão holística'));
    return;
  }
});

// RODA DA VIDA (genérico via tabela formularios)
router.post('/roda-vida', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { beneficiaria_id, dados } = (req.body ?? {}) as Record<string, any>;
    const createdBy = Number(req.user!.id);
    const result = await pool.query(
      `INSERT INTO formularios (tipo, beneficiaria_id, dados, status, usuario_id)
       VALUES ('roda_vida', $1, $2::jsonb, 'completo', $3) RETURNING *`,
      [beneficiaria_id, JSON.stringify(dados || {}), createdBy]
    );
    res.status(201).json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao criar Roda da Vida'));
    return;
  }
});

router.get('/roda-vida/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT * FROM formularios WHERE id = $1 AND tipo = $2', [id, 'roda_vida']);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Roda da Vida não encontrada')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter Roda da Vida'));
    return;
  }
});

router.put('/roda-vida/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const body = (req.body ?? {}) as Record<string, any>;
    const hasDados = Object.prototype.hasOwnProperty.call(body, 'dados');
    const { shouldUpdate, payload } = prepareJsonUpdate(hasDados, body.dados);
    const result = await pool.query(
      `UPDATE formularios
         SET dados = CASE
               WHEN $2::boolean = FALSE THEN dados
               WHEN $3::text IS NULL THEN NULL
               ELSE $3::jsonb
             END,
             updated_at = NOW()
       WHERE id = $1 AND tipo = $4
       RETURNING *`,
      [id, shouldUpdate, payload, 'roda_vida']
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Roda da Vida não encontrada')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao atualizar Roda da Vida'));
    return;
  }
});

router.get('/visao-holistica/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT * FROM visao_holistica WHERE id = $1', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Registro não encontrado')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter visão holística'));
    return;
  }
});
router.get('/visao-holistica/:id/pdf', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('SELECT id, beneficiaria_id, dados, created_at FROM visao_holistica WHERE id = $1', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Registro não encontrado')); return; }
    const pdf = await renderVisaoHolisticaPdf(result.rows[0]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="visao_holistica_${id}.pdf"`);
    res.send(pdf);
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao exportar visão holística'));
    return;
  }
});

// Série temporal da Ficha de Evolução por beneficiária
router.get('/ficha-evolucao/beneficiaria/:beneficiariaId/series', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { beneficiariaId } = req.params as any;
    const result = await pool.query(
      `SELECT to_char(created_at, 'YYYY-MM') as mes, COUNT(*)::int as total
       FROM ficha_evolucao WHERE beneficiaria_id = $1
       GROUP BY 1 ORDER BY 1`,
      [beneficiariaId]
    );
    res.json(successResponse({ data: result.rows }));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter série de evolução'));
    return;
  }
});

router.get('/visao-holistica/beneficiaria/:beneficiariaId', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { beneficiariaId } = req.params as any;
    const result = await pool.query(
      'SELECT * FROM visao_holistica WHERE beneficiaria_id = $1 ORDER BY created_at DESC',
      [beneficiariaId]
    );
    res.json(successResponse(result.rows));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao listar visões holísticas'));
    return;
  }
});

router.put('/visao-holistica/:id', authenticateToken, async (req, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const rawBody = (req.body ?? {}) as Record<string, any>;
    const hasExplicitDados = Object.prototype.hasOwnProperty.call(rawBody, 'dados');
    const payloadSource = hasExplicitDados ? rawBody.dados : rawBody;
    const hasContent =
      hasExplicitDados ||
      (payloadSource && typeof payloadSource === 'object' && Object.keys(payloadSource as Record<string, any>).length > 0);
    const { shouldUpdate, payload } = prepareJsonUpdate(hasContent, payloadSource);
    const result = await pool.query(
      `UPDATE visao_holistica
         SET dados = CASE
               WHEN $2::boolean = FALSE THEN dados
               WHEN $3::text IS NULL THEN NULL
               ELSE $3::jsonb
             END
       WHERE id = $1
       RETURNING *`,
      [id, shouldUpdate, payload]
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Registro não encontrado')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao atualizar visão holística'));
    return;
  }
});

export default router;

// ========= GENÉRICOS =========
// Listar formularios (genéricos) com filtros e paginação
router.get('/', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const limit = parseInt((req.query.limit as string) || '20', 10);
    const page = parseInt((req.query.page as string) || '1', 10);
    const tipo = (req.query.tipo as string) || undefined;
    const beneficiaria_id = (req.query.beneficiaria_id as string) || undefined;

    const where: string[] = [];
    const params: any[] = [];
    let idx = 1;
    if (tipo) { where.push(`tipo = $${idx++}`); params.push(tipo); }
    if (beneficiaria_id) { where.push(`beneficiaria_id = $${idx++}`); params.push(parseInt(beneficiaria_id)); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const offset = (Math.max(1, page) - 1) * Math.max(1, limit);
    const sql = `SELECT *, COUNT(*) OVER() as total_count FROM formularios ${whereSql} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx+1}`;
    params.push(limit, offset);
    const result = await pool.query(sql, params);
    const total = parseInt(result.rows[0]?.total_count || '0', 10);
    res.json(successResponse({ data: result.rows, pagination: { page, limit, total } }));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao listar formulários'));
    return;
  }
});

// Agregador: listar todos os formulários (dedicados + genéricos) de uma beneficiária
router.get('/beneficiaria/:beneficiariaId', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const beneficiariaId = Number(req.params.beneficiariaId);
    if (!Number.isInteger(beneficiariaId) || beneficiariaId <= 0) {
      res.status(400).json(errorResponse('beneficiariaId inválido'));
      return;
    }

    const {
      tipo,
      status,
      origem,
      inicio,
      fim,
      page = '1',
      limit = '25',
    } = (req.query ?? {}) as Record<string, string | string[]>;

    const filters: string[] = ['beneficiaria_id = $1'];
    const values: Array<string | number | Date> = [beneficiariaId];
    let paramIndex = 2;

    if (typeof tipo === 'string' && tipo.trim().length > 0 && tipo !== 'todos') {
      filters.push(`tipo = $${paramIndex}`);
      values.push(tipo.trim());
      paramIndex += 1;
    }

    if (typeof status === 'string' && status.trim().length > 0) {
      filters.push(`status = $${paramIndex}`);
      values.push(status.trim());
      paramIndex += 1;
    }

    if (typeof origem === 'string' && origem.trim().length > 0) {
      filters.push(`origem = $${paramIndex}`);
      values.push(origem.trim());
      paramIndex += 1;
    }

    const parseDateParam = (input?: string | string[]) => {
      if (typeof input !== 'string') return null;
      const trimmed = input.trim();
      if (!trimmed) return null;
      const parsed = new Date(trimmed);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    };

    const startDate = parseDateParam(inicio);
    const endDate = parseDateParam(fim);

    if (startDate) {
      filters.push(`created_at >= $${paramIndex}`);
      values.push(startDate);
      paramIndex += 1;
    }

    if (endDate) {
      filters.push(`created_at <= $${paramIndex}`);
      values.push(endDate);
      paramIndex += 1;
    }

    const pageParam = Array.isArray(page) ? page[0] : page;
    const limitParam = Array.isArray(limit) ? limit[0] : limit;

    const pageNumber = Number.parseInt(pageParam ?? '1', 10);
    const limitNumber = Number.parseInt(limitParam ?? '25', 10);

    const safePage = Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1;
    const safeLimitRaw = Number.isFinite(limitNumber) && limitNumber > 0 ? limitNumber : 25;
    const safeLimit = Math.min(safeLimitRaw, 100);
    const offset = (safePage - 1) * safeLimit;

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const dataQuery = `
      SELECT
        id,
        beneficiaria_id,
        tipo,
        dados,
        status,
        observacoes,
        created_at,
        updated_at,
        created_by,
        created_by_name,
        categoria,
        origem,
        termo_categoria,
        versao_texto,
        decisao,
        base_legal,
        evidencia
      FROM vw_formularios_beneficiaria
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    const countQuery = `
      SELECT COUNT(*)::int AS total
      FROM vw_formularios_beneficiaria
      ${whereClause}
    `;

    const [dataResult, totalResult, statusBreakdown] = await Promise.all([
      pool.query(dataQuery, [...values, safeLimit, offset]),
      pool.query<{ total: number }>(countQuery, values),
      pool.query<{ status: string | null; total: number }>(
        `SELECT status, COUNT(*)::int AS total
         FROM vw_formularios_beneficiaria
         ${whereClause}
         GROUP BY status`,
        values
      ),
    ]);

    const total = totalResult.rows[0]?.total ?? 0;
    const statusFilters = statusBreakdown.rows.reduce<Record<string, number>>((acc, row) => {
      const key = row.status ?? 'indefinido';
      acc[key] = row.total;
      return acc;
    }, {});
    const concluidos = statusFilters.concluido ?? 0;
    const aprovados = statusFilters.aprovado ?? 0;
    const pendentes = total - concluidos;

    res.json(
      successResponse({
        data: dataResult.rows,
        total,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          hasMore: safePage * safeLimit < total,
        },
        meta: {
          totais: {
            total,
            concluidos,
            aprovados,
            pendentes,
          },
          statusFilters,
        },
      })
    );
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao listar formulários da beneficiária'));
    return;
  }
});

// Criar formulário genérico por tipo
router.post('/:tipo', authenticateToken,
  validateRequest(z.object({
    body: z.object({
      beneficiaria_id: z.coerce.number(),
      dados: z.any().optional(),
      status: z.string().optional(),
      observacoes: z.string().optional(),
    }),
    params: z.object({ tipo: z.string().min(1) }),
    query: z.any().optional(),
  })),
  async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { tipo } = req.params as any;
    const { beneficiaria_id, dados, status, observacoes } = (req.body || {}) as any;
    const userId = Number(req.user!.id);
    if (!beneficiaria_id) { res.status(400).json(errorResponse('beneficiaria_id é obrigatório')); return; }
    const created = await pool.query(
      `INSERT INTO formularios (tipo, beneficiaria_id, dados, status, observacoes, usuario_id)
       VALUES ($1,$2,$3::jsonb,COALESCE($4,'completo'),$5,$6) RETURNING *`,
      [tipo, beneficiaria_id, JSON.stringify(dados || {}), status, observacoes || null, userId]
    );
    res.status(201).json(successResponse(created.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao criar formulário'));
    return;
  }
});

// Obter/Atualizar genérico e Exportar PDF
router.get('/:tipo/:id', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { tipo, id } = req.params as any;
    const result = await pool.query('SELECT * FROM formularios WHERE id = $1 AND tipo = $2', [id, tipo]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Formulário não encontrado')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao obter formulário'));
    return;
  }
});

router.put('/:tipo/:id', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { tipo, id } = req.params as any;
    const body = (req.body || {}) as Record<string, any>;
    const hasDados = Object.prototype.hasOwnProperty.call(body, 'dados');
    const { shouldUpdate, payload } = prepareJsonUpdate(hasDados, body.dados);
    const statusParam = body.status ?? null;
    const observacoesParam = body.observacoes ?? null;
    const result = await pool.query(
      `UPDATE formularios
         SET dados = CASE
               WHEN $2::boolean = FALSE THEN dados
               WHEN $3::text IS NULL THEN NULL
               ELSE $3::jsonb
             END,
             status = COALESCE($4, status),
             observacoes = COALESCE($5, observacoes),
             updated_at = NOW()
       WHERE id = $1 AND tipo = $6
       RETURNING *`,
      [id, shouldUpdate, payload, statusParam, observacoesParam, tipo]
    );
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Formulário não encontrado')); return; }
    res.json(successResponse(result.rows[0]));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao atualizar formulário'));
    return;
  }
});

router.get('/:tipo/:id/pdf', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { tipo, id } = req.params as any;
    const result = await pool.query('SELECT * FROM formularios WHERE id = $1 AND tipo = $2', [id, tipo]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Formulário não encontrado')); return; }
    const pdf = await renderFormPdf(result.rows[0], { titulo: 'Formulário', subtitulo: `Tipo: ${tipo}` });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="form_${tipo}_${id}.pdf"`);
    res.send(pdf);
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao exportar PDF'));
    return;
  }
});

// Excluir formulário genérico por ID
router.delete('/:id', authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  try {
    const { id } = req.params as any;
    const result = await pool.query('DELETE FROM formularios WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) { res.status(404).json(errorResponse('Formulário não encontrado')); return; }
    res.json(successResponse({ id }));
    return;
  } catch (error) {
    res.status(500).json(errorResponse('Erro ao excluir formulário'));
    return;
  }
});
