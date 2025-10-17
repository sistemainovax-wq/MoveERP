import { type Pool } from 'pg';
import { PostgresBaseRepository } from './postgresBaseRepository';
import type { Oficina } from '../validators/oficina.validator';

export class OficinaRepository extends PostgresBaseRepository<Oficina> {
  constructor(pool: Pool) {
    super(pool, 'oficinas');
  }
}
