const path = require('path');
const dotenv = require('dotenv');
const { Pool } = require('pg');
const { createInitialUsers } = require('./create-initial-data');
const Redis = require('ioredis');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const pool = new Pool({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  database: process.env.POSTGRES_DB || 'assist_move_assist',
  user: process.env.POSTGRES_USER || 'postgres',
  password: process.env.POSTGRES_PASSWORD || 'postgres',
});

const log = (message) => console.log(`[INFO] ${message}`);
const success = (message) => console.log(`[OK] ${message}`);

async function ensureFormulario(client, tipo, beneficiariaId, usuarioId, dados) {
  const existing = await client.query(
    'SELECT id FROM formularios WHERE tipo = $1 AND beneficiaria_id = $2 LIMIT 1',
    [tipo, beneficiariaId]
  );

  if (existing.rowCount > 0) {
    return existing.rows[0].id;
  }

  const insert = await client.query(
    `INSERT INTO formularios (
      tipo,
      beneficiaria_id,
      data_preenchimento,
      dados,
      status,
      observacoes,
      usuario_id,
      created_at,
      updated_at
    ) VALUES (
      $1, $2, NOW(), $3, 'concluido', 'Registro automatizado pela rotina demo',
      $4, NOW(), NOW()
    ) RETURNING id`,
    [tipo, beneficiariaId, JSON.stringify(dados), usuarioId]
  );

  return insert.rows[0].id;
}

async function ensureSpecificForm(client, table, beneficiariaId, usuarioId, dados) {
  const existing = await client.query(
    `SELECT id FROM ${table} WHERE beneficiaria_id = $1 LIMIT 1`,
    [beneficiariaId]
  );

  if (existing.rowCount > 0) {
    return existing.rows[0].id;
  }

  const insert = await client.query(
    `INSERT INTO ${table} (beneficiaria_id, dados, created_by, created_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING id`,
    [beneficiariaId, JSON.stringify(dados), usuarioId]
  );

  return insert.rows[0].id;
}

async function ensurePlanoAcao(client, beneficiaria, usuarioId) {
  const existing = await client.query(
    'SELECT id FROM planos_acao WHERE beneficiaria_id = $1 LIMIT 1',
    [beneficiaria.id]
  );

  if (existing.rowCount > 0) {
    return existing.rows[0].id;
  }

  const plano = await client.query(
    `INSERT INTO planos_acao (
      beneficiaria_id,
      criado_por,
      objetivo_principal,
      areas_prioritarias,
      observacoes,
      primeira_avaliacao_em,
      primeira_avaliacao_nota,
      assinatura_beneficiaria,
      assinatura_responsavel
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9
    ) RETURNING id`,
    [
      beneficiaria.id,
      usuarioId,
      `Fortalecer a autonomia socioeconomica de ${beneficiaria.nome_completo}`,
      ['Empregabilidade', 'Saude Integral', 'Rede de Apoio'],
      'Plano criado automaticamente para fins de demonstracao.',
      new Date(),
      'Em andamento',
      beneficiaria.nome_completo,
      'Equipe Move Marias',
    ]
  );

  return plano.rows[0].id;
}

async function ensurePlanoItens(client, planoId) {
  const count = await client.query(
    'SELECT COUNT(*)::int AS total FROM plano_acao_itens WHERE plano_id = $1',
    [planoId]
  );

  if (count.rows[0].total > 0) {
    return;
  }

  const itens = [
    {
      titulo: 'Participar de oficina de empreendedorismo',
      responsavel: 'Equipe Move Marias',
      prazo: new Date(new Date().setMonth(new Date().getMonth() + 1)),
      status: 'em_andamento',
      suporte: 'Mentoria e material didatico',
    },
    {
      titulo: 'Atualizar curriculo profissional',
      responsavel: 'Assistente Social',
      prazo: new Date(new Date().setMonth(new Date().getMonth() + 2)),
      status: 'pendente',
      suporte: 'Apoio na revisao e impressao',
    },
    {
      titulo: 'Agendar consulta psicologica',
      responsavel: 'Rede Parceira',
      prazo: new Date(new Date().setMonth(new Date().getMonth() + 1)),
      status: 'concluido',
      suporte: 'Encaminhamento e transporte',
    },
  ];

  for (const item of itens) {
    await client.query(
      `INSERT INTO plano_acao_itens (
        plano_id,
        titulo,
        responsavel,
        prazo,
        status,
        suporte_oferecido,
        criado_em,
        atualizado_em
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
      [planoId, item.titulo, item.responsavel, item.prazo, item.status, item.suporte]
    );
  }
}

async function upsertProject(client, projeto) {
  const existing = await client.query(
    'SELECT id FROM projetos WHERE nome = $1 LIMIT 1',
    [projeto.nome]
  );

  if (existing.rowCount > 0) {
    const id = existing.rows[0].id;
    await client.query(
      `UPDATE projetos
         SET descricao = $2,
             data_inicio = $3,
             data_fim_prevista = $4,
             status = $5,
             responsavel_id = $6,
             orcamento = $7,
             local_execucao = $8,
             data_atualizacao = NOW()
       WHERE id = $1`,
      [
        id,
        projeto.descricao,
        projeto.data_inicio,
        projeto.data_fim_prevista,
        projeto.status,
        projeto.responsavel_id,
        projeto.orcamento,
        projeto.local_execucao,
      ]
    );
    return id;
  }

  const insert = await client.query(
    `INSERT INTO projetos (
      nome, descricao, data_inicio, data_fim_prevista, status,
      responsavel_id, orcamento, local_execucao, ativo, data_criacao, data_atualizacao
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, TRUE, NOW(), NOW()
    ) RETURNING id`,
    [
      projeto.nome,
      projeto.descricao,
      projeto.data_inicio,
      projeto.data_fim_prevista,
      projeto.status,
      projeto.responsavel_id,
      projeto.orcamento,
      projeto.local_execucao,
    ]
  );

  return insert.rows[0].id;
}

async function upsertOficina(client, oficina) {
  const existing = await client.query(
    'SELECT id FROM oficinas WHERE nome = $1 LIMIT 1',
    [oficina.nome]
  );

  if (existing.rowCount > 0) {
    const id = existing.rows[0].id;
    await client.query(
      `UPDATE oficinas
         SET descricao = $2,
             instrutor = $3,
             data_inicio = $4,
             data_fim = $5,
             horario_inicio = $6,
             horario_fim = $7,
             local = $8,
             vagas_total = $9,
             projeto_id = $10,
             responsavel_id = $11,
             status = $12,
             ativo = TRUE,
             data_atualizacao = NOW()
       WHERE id = $1`,
      [
        id,
        oficina.descricao,
        oficina.instrutor,
        oficina.data_inicio,
        oficina.data_fim,
        oficina.horario_inicio,
        oficina.horario_fim,
        oficina.local,
        oficina.vagas_total,
        oficina.projeto_id,
        oficina.responsavel_id,
        oficina.status,
      ]
    );
    return id;
  }

  const insert = await client.query(
    `INSERT INTO oficinas (
      nome, descricao, instrutor, data_inicio, data_fim,
      horario_inicio, horario_fim, local, vagas_total, projeto_id,
      responsavel_id, status, ativo, data_criacao, data_atualizacao
    ) VALUES (
      $1, $2, $3, $4, $5,
      $6, $7, $8, $9, $10,
      $11, $12, TRUE, NOW(), NOW()
    ) RETURNING id`,
    [
      oficina.nome,
      oficina.descricao,
      oficina.instrutor,
      oficina.data_inicio,
      oficina.data_fim,
      oficina.horario_inicio,
      oficina.horario_fim,
      oficina.local,
      oficina.vagas_total,
      oficina.projeto_id,
      oficina.responsavel_id,
      oficina.status,
    ]
  );

  return insert.rows[0].id;
}

async function ensureParticipacoes(client, projetoId, beneficiarias) {
  for (const beneficiaria of beneficiarias) {
    const existing = await client.query(
      'SELECT id FROM participacoes WHERE projeto_id = $1 AND beneficiaria_id = $2 LIMIT 1',
      [projetoId, beneficiaria.id]
    );

    if (existing.rowCount > 0) {
      continue;
    }

    await client.query(
      `INSERT INTO participacoes (
        projeto_id, beneficiaria_id, status, ativo, data_inscricao
      ) VALUES ($1, $2, 'inscrita', TRUE, NOW())`,
      [projetoId, beneficiaria.id]
    );
  }
}

async function ensurePresencas(client, oficina, beneficiarias) {
  const dataEncontro =
    oficina.data_inicio instanceof Date
      ? oficina.data_inicio
      : new Date(oficina.data_inicio || Date.now());

  const encontroDate = new Date(
    Date.UTC(dataEncontro.getFullYear(), dataEncontro.getMonth(), dataEncontro.getDate())
  );

  for (const beneficiaria of beneficiarias) {
    const existing = await client.query(
      `SELECT id FROM oficina_presencas
        WHERE oficina_id = $1 AND beneficiaria_id = $2 AND data_encontro = $3
        LIMIT 1`,
      [oficina.id, beneficiaria.id, encontroDate]
    );

    if (existing.rowCount > 0) {
      await client.query(
        `UPDATE oficina_presencas
            SET presente = TRUE,
                observacoes = 'Presenca registrada automaticamente (demo).',
                data_registro = NOW()
          WHERE id = $1`,
        [existing.rows[0].id]
      );
      continue;
    }

    await client.query(
      `INSERT INTO oficina_presencas (
        oficina_id, beneficiaria_id, presente, observacoes, data_registro, data_encontro
      ) VALUES ($1, $2, TRUE, 'Presenca registrada automaticamente (demo).', NOW(), $3)`,
      [oficina.id, beneficiaria.id, encontroDate]
    );
  }
}

async function ensureFeedPosts(client, autor) {
  const posts = [
    {
      titulo: 'Nova turma de empreendedorismo feminino',
      conteudo:
        'Estamos abrindo vagas para a nova turma da oficina de empreendedorismo feminino. Garanta sua participacao!',
      tipo: 'anuncio',
      imagem_url: 'https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=960&q=80',
    },
    {
      titulo: 'Conquista da semana',
      conteudo:
        'Parabens as beneficiarias que concluiram o plano de desenvolvimento individual! Continuamos juntas nessa jornada.',
      tipo: 'conquista',
      imagem_url: 'https://images.unsplash.com/photo-1521737604893-ef542f1f6d0b?auto=format&fit=crop&w=960&q=80',
    },
    {
      titulo: 'Agenda cultural',
      conteudo:
        'Confira os eventos culturais parceiros disponiveis para este mes. Ha oportunidades de lazer para toda a familia.',
      tipo: 'evento',
      imagem_url: 'https://images.unsplash.com/photo-1489515217757-5fd1be406fef?auto=format&fit=crop&w=960&q=80',
    },
    {
      titulo: 'Dia de oficina registrou momentos especiais',
      conteudo:
        'Compartilhamos cliques inspiradores da ultima oficina de saude emocional. A energia foi contagiante!',
      tipo: 'noticia',
      imagem_url: 'https://images.unsplash.com/photo-1521737604893-7344150be9a6?auto=format&fit=crop&w=960&q=80',
    },
  ];

  for (const post of posts) {
    const existing = await client.query(
      'SELECT id FROM feed_posts WHERE titulo = $1 LIMIT 1',
      [post.titulo]
    );

    if (existing.rowCount > 0) {
      await client.query(
        `UPDATE feed_posts
           SET conteudo = $2,
               tipo = $3,
               autor_id = $4,
               autor_nome = $5,
               imagem_url = $6,
               ativo = TRUE,
               data_atualizacao = NOW()
         WHERE id = $1`,
        [existing.rows[0].id, post.conteudo, post.tipo, String(autor.id), autor.nome, post.imagem_url || null]
      );
      continue;
    }

    await client.query(
      `INSERT INTO feed_posts (
        tipo, titulo, conteudo, autor_id, autor_nome, imagem_url,
        curtidas, comentarios, ativo, data_criacao, data_atualizacao
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        0, 0, TRUE, NOW(), NOW()
      )`,
      [post.tipo, post.titulo, post.conteudo, String(autor.id), autor.nome, post.imagem_url || null]
    );
  }
}

async function invalidateOficinasCache() {
  const redis = new Redis({
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD,
    db: Number(process.env.REDIS_DB || 0),
    keyPrefix: process.env.REDIS_PREFIX || 'assist-move:'
  });

  try {
    const prefix = redis.options?.keyPrefix ?? '';
    const keys = await redis.keys('oficinas:*');
    if (keys.length > 0) {
      const normalizedKeys = prefix
        ? keys.map((key) => key.startsWith(prefix) ? key.slice(prefix.length) : key)
        : keys;
      if (normalizedKeys.length > 0) {
        await redis.del(...normalizedKeys);
      }
    }
  } catch (error) {
    console.error('[WARN] Falhou ao limpar cache de oficinas:', error);
  } finally {
    redis.disconnect();
  }
}

async function ensureMensagens(client, usuarios) {
  if (usuarios.length < 2) {
    return;
  }

  const baseMensagens = [
    [
      'Ola! Precisamos alinhar a programacao das proximas oficinas.',
      'Claro, posso compartilhar o cronograma atualizado ate amanha.',
    ],
    [
      'Voce pode revisar as presencas registradas ontem?',
      'Ja estou conferindo. Aviso se identificar alguma divergencia.',
    ],
    [
      'Temos uma beneficiaria precisando de apoio juridico esta semana.',
      'Vamos acionar a rede parceira e retorno ainda hoje.',
    ],
  ];

  for (let i = 0; i < usuarios.length; i += 1) {
    for (let j = i + 1; j < usuarios.length; j += 1) {
      const autor = usuarios[i];
      const destinatario = usuarios[j];
      const mensagens = baseMensagens.map(([textoAutor, textoResposta], index) => ({
        autor_id: autor.id,
        destinatario_id: destinatario.id,
        conteudo: textoAutor,
        ordem: index * 2,
      })).concat(
        baseMensagens.map(([textoAutor, textoResposta], index) => ({
          autor_id: destinatario.id,
          destinatario_id: autor.id,
          conteudo: textoResposta,
          ordem: index * 2 + 1,
        }))
      );

      for (const mensagem of mensagens) {
        const existing = await client.query(
          `SELECT id FROM mensagens_usuario
           WHERE autor_id = $1 AND destinatario_id = $2 AND conteudo = $3 LIMIT 1`,
          [mensagem.autor_id, mensagem.destinatario_id, mensagem.conteudo]
        );

        if (existing.rowCount > 0) {
          continue;
        }

        await client.query(
          `INSERT INTO mensagens_usuario (
            autor_id, destinatario_id, conteudo, data_publicacao, lida, ativo
          ) VALUES ($1, $2, $3, NOW() - INTERVAL '${mensagem.ordem} minutes', FALSE, TRUE)`,
          [mensagem.autor_id, mensagem.destinatario_id, mensagem.conteudo]
        );
      }
    }
  }
}

async function populateDemoData() {
  await createInitialUsers();

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows: usuarios } = await client.query(
      'SELECT id, nome FROM usuarios WHERE ativo = TRUE ORDER BY id'
    );

    if (usuarios.length === 0) {
      throw new Error('Nenhum usuario ativo encontrado para atribuicoes.');
    }

    const responsavel =
      usuarios.find((u) => typeof u.nome === 'string' && u.nome.toLowerCase().includes('bruno')) ??
      usuarios[0];
    const { rows: beneficiarias } = await client.query(
      `SELECT id, nome_completo, created_at
         FROM beneficiarias
        WHERE deleted_at IS NULL
        ORDER BY id`
    );

    if (beneficiarias.length === 0) {
      throw new Error('Nenhuma beneficiaria encontrada. Cadastre beneficiarias antes de gerar os dados.');
    }

    log(`Gerando formularios e PAED para ${beneficiarias.length} beneficiarias...`);

    for (const beneficiaria of beneficiarias) {
      const anamneseDados = {
        composicao_familiar: 'Beneficiaria, dois filhos',
        situacao_habitacional: 'Alugada',
        tipo_moradia: 'Apartamento',
        condicoes_moradia: 'Adequada',
        renda_familiar_total: 1800,
        fonte_renda: 'Trabalho informal',
        beneficios_sociais: ['Bolsa Familia'],
        gastos_principais: 'Aluguel, alimentacao e transporte',
        condicao_saude_geral: 'Boa',
        problemas_saude: 'Nenhum problema cronico relatado',
        uso_medicamentos: false,
        medicamentos_uso: null,
        acompanhamento_medico: true,
        nivel_escolaridade: 'Ensino medio completo',
        desejo_capacitacao: 'Sim, curso de gestao financeira',
        areas_interesse: ['Empreendedorismo', 'Tecnologia'],
        rede_apoio: 'Familia e vizinhos',
        participacao_comunitaria: 'Participa de grupo de maes da comunidade',
        violencias_enfrentadas: 'Violencia psicologica previa',
        expectativas_programa: 'Reconstruir autonomia financeira',
        objetivos_pessoais: 'Abrir pequeno negocio de confeitaria',
        disponibilidade_participacao: 'Periodo da tarde',
        observacoes: 'Perfil com alta motivacao nas atividades.',
      };

      const rodaVidaDados = {
        saude_bem_estar: 7,
        desenvolvimento_pessoal: 8,
        vida_social: 6,
        ambiente_moradia: 5,
        trabalho_carreira: 4,
        financeiro: 3,
        relacoes_familiares: 8,
        vida_amorosa: 6,
        objetivos_acoes: {
          curto_prazo: 'Realizar acompanhamento psicologico mensal',
          medio_prazo: 'Participar de programa de capacitacao profissional',
          longo_prazo: 'Conquistar estabilidade financeira e autonomia',
        },
        observacoes: 'Necessidade de fortalecer rede de apoio e oportunidades profissionais.',
      };

      const planoDesenvolvimentoDados = {
        objetivos: {
          curto_prazo: [
            'Organizar financas domesticas',
            'Participar das duas proximas oficinas tematicas',
          ],
          medio_prazo: [
            'Iniciar atividade de geracao de renda',
            'Construir rede de clientes locais',
          ],
          longo_prazo: [
            'Estabilizar renda mensal acima de dois salarios minimos',
            'Concluir curso tecnico de gestao',
          ],
        },
        acoes_planejadas: [
          {
            objetivo: 'Organizar financas',
            acao: 'Usar planilha de orcamento enviada pela equipe',
            prazo: new Date(new Date().setMonth(new Date().getMonth() + 1)),
            status: 'em_andamento',
          },
          {
            objetivo: 'Capacitacao',
            acao: 'Concluir curso de empreendedorismo social',
            prazo: new Date(new Date().setMonth(new Date().getMonth() + 2)),
            status: 'pendente',
          },
          {
            objetivo: 'Geracao de renda',
            acao: 'Lancar catalogo digital dos produtos de confeitaria',
            prazo: new Date(new Date().setMonth(new Date().getMonth() + 3)),
            status: 'pendente',
          },
        ],
        recursos_necessarios: [
          'Mentoria financeira',
          'Equipamentos de cozinha',
          'Divulgacao on-line',
        ],
        suporte_requerido: 'Apoio para acessar microcredito solidario.',
        barreiras_identificadas: [
          'Falta de capital inicial',
          'Carga de trabalho domestico elevada',
        ],
        proximos_passos: 'Agendar encontro de acompanhamento em 30 dias.',
        observacoes: 'Beneficiaria demonstra engajamento e boa rede de apoio.',
      };

      await ensureFormulario(
        client,
        'anamnese_social',
        beneficiaria.id,
        responsavel.id,
        anamneseDados
      );
      await ensureFormulario(
        client,
        'roda_vida',
        beneficiaria.id,
        responsavel.id,
        rodaVidaDados
      );
      await ensureFormulario(
        client,
        'plano_desenvolvimento',
        beneficiaria.id,
        responsavel.id,
        planoDesenvolvimentoDados
      );

      await ensureSpecificForm(client, 'anamnese_social', beneficiaria.id, responsavel.id, anamneseDados);
      await ensureSpecificForm(client, 'ficha_evolucao', beneficiaria.id, responsavel.id, {
        resumo: 'Acompanhamento mensal registrando avancos na autonomia economica.',
        pontos_fortes: ['Autonomia', 'Rede de apoio familiar'],
        pontos_atencao: ['Dependencia financeira', 'Planejamento de carreira'],
        proximas_etapas: ['Referenciar para oficina de financas pessoais'],
      });
      await ensureSpecificForm(client, 'termos_consentimento', beneficiaria.id, responsavel.id, {
        consentiu: true,
        data_assinatura: new Date(),
        observacoes: 'Assinatura coletada digitalmente durante oficina de acolhimento.',
      });

      const planoId = await ensurePlanoAcao(client, beneficiaria, responsavel.id);
      await ensurePlanoItens(client, planoId);
    }

    success('Formularios e PAEDs gerados com sucesso.');

    log('Criando projetos estrategicos...');
    const projetos = [
      {
        nome: 'Projeto Caminhos para Autonomia',
        descricao:
          'Programa focado em mentorias, formacao profissional e apoio psicossocial as beneficiarias.',
        data_inicio: new Date(new Date().setMonth(new Date().getMonth() - 2)),
        data_fim_prevista: new Date(new Date().setMonth(new Date().getMonth() + 4)),
        status: 'em_andamento',
        responsavel_id: responsavel.id,
        orcamento: 85000,
        local_execucao: 'Sede Move Marias - Centro',
      },
      {
        nome: 'Projeto Rede de Oportunidades',
        descricao:
          'Articulacao com parceiros e empresas para insercao das beneficiarias no mercado de trabalho.',
        data_inicio: new Date(new Date().setMonth(new Date().getMonth() - 1)),
        data_fim_prevista: new Date(new Date().setMonth(new Date().getMonth() + 6)),
        status: 'planejamento',
        responsavel_id: responsavel.id,
        orcamento: 120000,
        local_execucao: 'Hub de Inovacao Social',
      },
    ];

    const projetoIds = [];
    for (const projeto of projetos) {
      const id = await upsertProject(client, projeto);
      projetoIds.push({ ...projeto, id });
    }
    success('Projetos ativos confirmados.');

    log('Vinculando beneficiarias aos projetos...');
    for (const projeto of projetoIds) {
      await ensureParticipacoes(client, projeto.id, beneficiarias);
    }
    success('Participacoes garantidas.');

    log('Criando oficinas e registrando presenca...');
    const oficinas = [
      {
        nome: 'Oficina de Empreendedorismo Feminino',
        descricao:
          'Curso pratico para criacao de pequenos negocios com foco em servicos e produtos artesanais.',
        instrutor: 'Carla Souza',
        data_inicio: new Date(),
        data_fim: new Date(new Date().setDate(new Date().getDate() + 30)),
        horario_inicio: '09:00',
        horario_fim: '12:00',
        local: 'Sala 2 - Sede Move Marias',
        vagas_total: 25,
        projeto_id: projetoIds[0]?.id || null,
        responsavel_id: responsavel.id,
        status: 'ativa',
      },
      {
        nome: 'Oficina de Saude Emocional',
        descricao:
          'Encontros semanais com praticas de autocuidado e fortalecimento emocional.',
        instrutor: 'Dra. Leticia Ferreira',
        data_inicio: new Date(new Date().setDate(new Date().getDate() - 7)),
        data_fim: new Date(new Date().setDate(new Date().getDate() + 21)),
        horario_inicio: '14:00',
        horario_fim: '16:00',
        local: 'Sala 5 - Centro Comunitario',
        vagas_total: 20,
        projeto_id: projetoIds[0]?.id || null,
        responsavel_id: responsavel.id,
        status: 'ativa',
      },
      {
        nome: 'Roda de Conversa sobre Direitos das Mulheres',
        descricao:
          'Espaco mensal para compartilhar experiencias e orientacoes juridicas.',
        instrutor: 'Equipe Juridica Parceira',
        data_inicio: new Date(),
        data_fim: new Date(new Date().setDate(new Date().getDate() + 60)),
        horario_inicio: '18:30',
        horario_fim: '20:00',
        local: 'Auditorio Parceiro Social',
        vagas_total: 40,
        projeto_id: projetoIds[1]?.id || null,
        responsavel_id: responsavel.id,
        status: 'ativa',
      },
      {
        nome: 'Laboratorio de Tecnologia e Inovacao',
        descricao:
          'Oficina voltada para habilidades digitais, prototipagem rapida e inovacao aberta.',
        instrutor: 'Marina Duarte',
        data_inicio: new Date(new Date().setMonth(new Date().getMonth() - 1)),
        data_fim: new Date(new Date().setMonth(new Date().getMonth() + 1)),
        horario_inicio: '18:00',
        horario_fim: '20:30',
        local: 'Laboratorio Criativo',
        vagas_total: 18,
        projeto_id: projetoIds[1]?.id || null,
        responsavel_id: responsavel.id,
        status: 'pausada',
      },
      {
        nome: 'Gestao Financeira Familiar',
        descricao:
          'Ciclo de encontros para planejamento financeiro domestico e estrategias de poupanca.',
        instrutor: 'Equipe Educacao Financeira Parceira',
        data_inicio: new Date(new Date().setMonth(new Date().getMonth() - 4)),
        data_fim: new Date(new Date().setMonth(new Date().getMonth() - 2)),
        horario_inicio: '10:00',
        horario_fim: '12:00',
        local: 'Sala Multiuso',
        vagas_total: 30,
        projeto_id: projetoIds[1]?.id || null,
        responsavel_id: responsavel.id,
        status: 'concluida',
      },
    ];

    const oficinaIds = [];
    for (const oficina of oficinas) {
      const id = await upsertOficina(client, oficina);
      oficinaIds.push({ ...oficina, id });
    }

    for (const oficina of oficinaIds) {
      await ensurePresencas(client, oficina, beneficiarias);
    }
    success('Oficinas e presencas atualizadas.');

    log('Publicando atualizacoes no feed...');
    await ensureFeedPosts(client, responsavel);
    success('Feed com postagens recentes.');

    log('Registrando conversas internas...');
    await ensureMensagens(client, usuarios);
    success('Mensagens trocadas registradas.');

    await client.query('COMMIT');
    success('Dados de demonstracao gerados com sucesso.');
    await invalidateOficinasCache();
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[ERROR] Falha ao popular dados de demonstracao:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  populateDemoData()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { populateDemoData };
