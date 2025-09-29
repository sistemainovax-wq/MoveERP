import { formatObjectDates } from '../utils/dateFormatter';
import type {
  Beneficiaria,
  BeneficiariaDetalhada,
  BeneficiariaResumo,
} from '../types/beneficiarias';

const BASE_DATE_FIELDS = ['data_nascimento', 'created_at', 'updated_at'];

export const mapBeneficiariaListItem = <T extends Beneficiaria | BeneficiariaResumo | Record<string, unknown>>(beneficiaria: T): T => {
  return formatObjectDates(
    beneficiaria as unknown as Record<string, unknown>,
    BASE_DATE_FIELDS
  ) as unknown as T;
};

export const mapBeneficiariaDetalhada = (beneficiaria: BeneficiariaDetalhada): BeneficiariaDetalhada => {
  const base = formatObjectDates(
    beneficiaria as unknown as Record<string, unknown>,
    [
      'data_nascimento',
      'rg_data_emissao',
      'created_at',
      'updated_at',
      'arquivada_em',
    ]
  ) as unknown as BeneficiariaDetalhada;

  const familiares =
    base.familiares?.map((familiar) =>
      formatObjectDates(
        familiar as unknown as Record<string, unknown>,
        ['data_nascimento', 'created_at']
      )
    ) ?? [];

  const dependentes =
    base.dependentes?.map((dependente) =>
      formatObjectDates(
        dependente as unknown as Record<string, unknown>,
        ['data_nascimento', 'created_at', 'updated_at']
      )
    ) ?? [];

  const historico =
    base.historico_atendimentos?.map((atendimento) =>
      formatObjectDates(
        atendimento as unknown as Record<string, unknown>,
        ['data', 'created_at', 'updated_at']
      )
    ) ?? [];

  const infoSocioeconomica = base.info_socioeconomica
    ? formatObjectDates(
        base.info_socioeconomica as unknown as Record<string, unknown>,
        ['created_at', 'updated_at']
      )
    : null;

  return {
    ...base,
    familiares: familiares as any,
    dependentes: dependentes as any,
    historico_atendimentos: historico as any,
    info_socioeconomica: infoSocioeconomica as any,
  };
};
