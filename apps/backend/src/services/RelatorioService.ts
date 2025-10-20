import { db } from '../database';
import { redis } from '../lib/redis';
import { logger } from '../services/logger';
import puppeteer from 'puppeteer';
import ExcelJS from 'exceljs';
import { stringify } from 'csv-stringify/sync';
import { renderTemplate } from '../templates/reports/render';
import type { QueueService } from './QueueService';
import { compress, type CompressibleFile } from '../utils/compression';

export interface GeneratedReport extends CompressibleFile {
  compressed?: boolean;
}

interface ReportOptions {
  template: string;
  filters?: Record<string, any>;
  format?: 'pdf' | 'excel' | 'csv';
  cacheTime?: number;
  compress?: boolean;
}

export class RelatorioService {
  constructor(private queueService?: QueueService) {}

  private sortFilters(value: any): any {
    if (Array.isArray(value)) {
      return value.map((item) => this.sortFilters(item));
    }

    if (value && typeof value === 'object') {
      return Object.keys(value)
        .sort()
        .reduce<Record<string, any>>((acc, key) => {
          acc[key] = this.sortFilters((value as Record<string, any>)[key]);
          return acc;
        }, {});
    }

    return value;
  }

  private async getCacheKey(
    template: string,
    filters: Record<string, any> = {},
    format: 'pdf' | 'excel' | 'csv' = 'pdf',
    shouldCompress = false
  ) {
    const normalizedFilters = this.sortFilters(filters ?? {});
    const filterHash = JSON.stringify(normalizedFilters);
    const normalizedFormat = String(format || 'pdf').toLowerCase();
    const compressFlag = shouldCompress ? 'compress' : 'plain';

    return `report:${template}:format:${normalizedFormat}:${compressFlag}:filters:${filterHash}`;
  }

  async generateReport(options: ReportOptions): Promise<GeneratedReport> {
    const {
      template,
      filters = {},
      format = 'pdf',
      cacheTime = 3600, // 1 hora
      compress: shouldCompress = false
    } = options;

    try {
      // Verificar cache
      const normalizedTemplate = String(template || '').toLowerCase();
      const cacheKey = await this.getCacheKey(normalizedTemplate, filters, format, shouldCompress);
      const cached = await redis.get(cacheKey);
      
      if (cached) {
        logger.info('Relatório encontrado no cache', { template: normalizedTemplate, filters });
        const parsed = JSON.parse(cached) as GeneratedReport & { data: string };
        return {
          ...parsed,
          data: Buffer.from(parsed.data, 'base64')
        };
      }

      // Buscar dados conforme template
      const data = await this.getReportData(normalizedTemplate, filters);

      // Renderizar HTML
      const html = await renderTemplate(normalizedTemplate, { data, filters });

      // Gerar arquivo no formato solicitado
      let result: GeneratedReport;
      if (format === 'pdf') {
        result = await this.generatePDF(html, normalizedTemplate);
      } else if (format === 'excel') {
        result = await this.generateExcel(data, normalizedTemplate);
      } else {
        result = await this.generateCSV(data, normalizedTemplate);
      }

      // Comprimir se necessário
      if (shouldCompress && result.size > 1024 * 1024) { // > 1MB
        result = await compress(result);
      }

      // Salvar no cache
      await redis.setex(
        cacheKey,
        cacheTime,
        JSON.stringify({
          ...result,
          data: result.data.toString('base64')
        })
      );

      return result;

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      logger.error('Erro ao gerar relatório', {
        template,
        filters,
        error: message
      });
      throw error instanceof Error ? error : new Error(message);
    }
  }

  private normalizeFilterDate(value: unknown): string | null {
    if (!value) return null;
    const parsed = new Date(String(value));
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString().slice(0, 10);
  }

  private async getReportData(template: string, filters: Record<string, any>): Promise<any[]> {
    const start = this.normalizeFilterDate(filters.start_date ?? filters.data_inicio);
    const end = this.normalizeFilterDate(filters.end_date ?? filters.data_fim);

    switch (template) {
      case 'beneficiarias_completo': {
        const conditions: string[] = ['b.deleted_at IS NULL'];
        const params: any[] = [];
        if (start) {
          params.push(start);
          conditions.push(`b.created_at >= $${params.length}`);
        }
        if (end) {
          params.push(end);
          conditions.push(`b.created_at <= $${params.length}`);
        }
        if (filters.id) {
          params.push(filters.id);
          conditions.push(`b.id = $${params.length}`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        return db.manyOrNone(
          `
            SELECT
              b.id,
              b.nome_completo,
              b.cpf,
              b.status,
              b.escolaridade,
              b.renda_familiar,
              b.created_at,
              COUNT(DISTINCT f.id) AS total_formularios,
              COUNT(DISTINCT pa.id) AS total_participacoes
            FROM beneficiarias b
            LEFT JOIN formularios f ON f.beneficiaria_id = b.id
            LEFT JOIN participacoes pa ON pa.beneficiaria_id = b.id
            ${whereClause}
            GROUP BY b.id
            ORDER BY b.created_at DESC
            LIMIT 500
          `,
          params
        );
      }

      case 'participacao_oficinas': {
        const conditions: string[] = ['o.ativo = true'];
        const params: any[] = [];
        if (start) {
          params.push(start);
          conditions.push(`o.data_inicio >= $${params.length}`);
        }
        if (end) {
          params.push(end);
          conditions.push(`o.data_inicio <= $${params.length}`);
        }
        if (filters.oficina_id) {
          params.push(filters.oficina_id);
          conditions.push(`o.id = $${params.length}`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

        return db.manyOrNone(
          `
            SELECT
              o.id AS oficina_id,
              o.nome,
              o.data_inicio,
              o.data_fim,
              o.status,
              COALESCE(COUNT(DISTINCT op.beneficiaria_id), 0) AS participantes_unicos,
              COALESCE(SUM(CASE WHEN op.presente THEN 1 ELSE 0 END), 0) AS presencas_confirmadas,
              COALESCE(COUNT(op.id), 0) AS registros_presenca
            FROM oficinas o
            LEFT JOIN oficina_presencas op ON op.oficina_id = o.id
            ${whereClause}
            GROUP BY o.id
            ORDER BY o.data_inicio DESC NULLS LAST
          `,
          params
        );
      }

      case 'produtividade_equipe': {
        const usersParams: any[] = [];
        let usersWhere = 'WHERE ativo = true';
        if (filters.user_id) {
          usersParams.push(filters.user_id);
          usersWhere += ` AND id = $${usersParams.length}`;
        }

        const users = await db.manyOrNone<{ id: number; nome: string }>(
          `SELECT id, nome FROM usuarios ${usersWhere} ORDER BY nome`,
          usersParams
        );

        const formulariosConditions: string[] = [];
        const formulariosParams: any[] = [];
        if (start) {
          formulariosParams.push(start);
          formulariosConditions.push(`created_at >= $${formulariosParams.length}`);
        }
        if (end) {
          formulariosParams.push(end);
          formulariosConditions.push(`created_at <= $${formulariosParams.length}`);
        }
        const formulariosWhere = formulariosConditions.length ? `WHERE ${formulariosConditions.join(' AND ')}` : '';
        const formulariosCounts = await db.manyOrNone<{ usuario_id: number; total: number }>(
          `
            SELECT usuario_id, COUNT(*)::int AS total
            FROM formularios
            ${formulariosWhere}
            GROUP BY usuario_id
          `,
          formulariosParams
        );

        const historicoConditions: string[] = [];
        const historicoParams: any[] = [];
        if (start) {
          historicoParams.push(start);
          historicoConditions.push(`data_atendimento >= $${historicoParams.length}`);
        }
        if (end) {
          historicoParams.push(end);
          historicoConditions.push(`data_atendimento <= $${historicoParams.length}`);
        }
        const historicoWhere = historicoConditions.length ? `WHERE ${historicoConditions.join(' AND ')}` : '';
        const historicoCounts = await db.manyOrNone<{ usuario_id: number; total: number }>(
          `
            SELECT usuario_id, COUNT(*)::int AS total
            FROM historico_atendimentos
            ${historicoWhere}
            GROUP BY usuario_id
          `,
          historicoParams
        );

        const formulariosMap = new Map(
          formulariosCounts
            .filter((row) => row.usuario_id !== null)
            .map((row) => [Number(row.usuario_id), Number(row.total)])
        );
        const historicoMap = new Map(
          historicoCounts
            .filter((row) => row.usuario_id !== null)
            .map((row) => [Number(row.usuario_id), Number(row.total)])
        );

        return users.map((user) => {
          const totalFormularios = formulariosMap.get(user.id) ?? 0;
          const totalAtendimentos = historicoMap.get(user.id) ?? 0;
          return {
            usuario_id: user.id,
            usuario_nome: user.nome,
            total_formularios: totalFormularios,
            total_atendimentos: totalAtendimentos,
            pontuacao_produtividade: totalFormularios + totalAtendimentos,
          };
        });
      }

      case 'timeline_atividades': {
        const limit = Number(filters.limit ?? 100);
        const beneficiariaId = filters.beneficiaria_id ?? null;

        const formulariosConditions: string[] = [];
        const formulariosParams: any[] = [];
        if (beneficiariaId) {
          formulariosParams.push(beneficiariaId);
          formulariosConditions.push(`f.beneficiaria_id = $${formulariosParams.length}`);
        }
        if (start) {
          formulariosParams.push(start);
          formulariosConditions.push(`f.created_at >= $${formulariosParams.length}`);
        }
        if (end) {
          formulariosParams.push(end);
          formulariosConditions.push(`f.created_at <= $${formulariosParams.length}`);
        }
        const formulariosWhere = formulariosConditions.length ? `WHERE ${formulariosConditions.join(' AND ')}` : '';

        const historicoConditions: string[] = [];
        const historicoParams: any[] = [];
        if (beneficiariaId) {
          historicoParams.push(beneficiariaId);
          historicoConditions.push(`h.beneficiaria_id = $${historicoParams.length}`);
        }
        if (start) {
          historicoParams.push(start);
          historicoConditions.push(`h.data_atendimento >= $${historicoParams.length}`);
        }
        if (end) {
          historicoParams.push(end);
          historicoConditions.push(`h.data_atendimento <= $${historicoParams.length}`);
        }
        const historicoWhere = historicoConditions.length ? `WHERE ${historicoConditions.join(' AND ')}` : '';

        const formularios = await db.manyOrNone(
          `
            SELECT
              f.id,
              f.beneficiaria_id,
              b.nome_completo AS beneficiaria_nome,
              f.tipo,
              f.created_at AS data_atividade,
              'formulario' AS origem
            FROM formularios f
            LEFT JOIN beneficiarias b ON b.id = f.beneficiaria_id
            ${formulariosWhere}
          `,
          formulariosParams
        );

        const historico = await db.manyOrNone(
          `
            SELECT
              h.id,
              h.beneficiaria_id,
              b.nome_completo AS beneficiaria_nome,
              h.tipo_atendimento AS tipo,
              h.data_atendimento AS data_atividade,
              'atendimento' AS origem
            FROM historico_atendimentos h
            LEFT JOIN beneficiarias b ON b.id = h.beneficiaria_id
            ${historicoWhere}
          `,
          historicoParams
        );

        return [...formularios, ...historico]
          .sort((a, b) => new Date(b.data_atividade).getTime() - new Date(a.data_atividade).getTime())
          .slice(0, Number.isFinite(limit) && limit > 0 ? limit : 100);
      }

      default:
        throw new Error(`Template de relatório não encontrado: ${template}`);
    }
  }

  private async generatePDF(html: string, template: string): Promise<GeneratedReport> {
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox']
    });

    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });

      const pdfData = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: {
          top: '20mm',
          right: '20mm',
          bottom: '20mm',
          left: '20mm'
        }
      });

      const buffer = Buffer.isBuffer(pdfData) ? pdfData : Buffer.from(pdfData);

      return {
        data: buffer,
        size: buffer.byteLength,
        mimeType: 'application/pdf',
        fileName: `${template}.pdf`
      };

    } finally {
      await browser.close();
    }
  }

  private async generateExcel(data: any[], template: string): Promise<GeneratedReport> {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Relatório');

    // Adicionar cabeçalhos
    if (data.length > 0) {
      worksheet.columns = Object.keys(data[0]).map((key) => ({
        header: key,
        key,
        width: 20,
      }));
      worksheet.addRows(data);
    }

    if (worksheet.rowCount === 0) {
      worksheet.columns = [{ header: 'Mensagem', key: 'mensagem', width: 40 }];
      worksheet.addRow({ mensagem: 'Nenhum dado disponível para o período selecionado.' });
    }

    // Estilizar cabeçalhos
    worksheet.getRow(1).font = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4F81BD' },
    };

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.isBuffer(arrayBuffer) ? arrayBuffer : Buffer.from(arrayBuffer);

    return {
      data: buffer,
      size: buffer.byteLength,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      fileName: `${template}.xlsx`
    };
  }

  private async generateCSV(data: any[], template: string): Promise<GeneratedReport> {
    const csv = stringify(data, {
      header: true,
    });

    const buffer = Buffer.from(csv, 'utf-8');
    return {
      data: buffer,
      size: buffer.byteLength,
      mimeType: 'text/csv',
      fileName: `${template}.csv`,
    };
  }

  async scheduleReport(schedule: string, options: ReportOptions): Promise<any> {
    if (!this.queueService) {
      throw new Error('Serviço de fila não configurado para agendamento de relatórios');
    }

    return this.queueService.enqueue('generate_report', {
      schedule,
      options
    });
  }

  async getScheduledReports(): Promise<any[]> {
    return db.manyOrNone(`
      SELECT * FROM job_queue
      WHERE job_type = 'generate_report'
      AND status = 'pending'
      ORDER BY scheduled_at
    `);
  }
}
