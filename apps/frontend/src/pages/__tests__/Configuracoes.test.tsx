import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';

import { UsuariosTab, PapeisTab, PermissoesTab } from '../Configuracoes';
import * as usuariosModule from '@/hooks/useConfiguracoesUsuarios';
import * as permissoesModule from '@/hooks/useConfiguracoesPermissoes';
import type {
  ConfiguracaoUsuario,
  PaginatedCollection,
  PermissionSummary,
  UsuarioPermissions,
} from '@/types/configuracoes';

vi.mock('@/components/ui/card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CardTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  CardContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled, ...rest }: any) => (
    <button type="button" onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  ),
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ value, onChange, ...rest }: any) => (
    <input value={value} onChange={onChange} {...rest} />
  ),
}));

const createQueryResult = <T,>(overrides: Partial<UseQueryResult<T, Error>> = {}) => ({
  data: undefined,
  error: null,
  isLoading: false,
  isError: false,
  isSuccess: true,
  status: 'success',
  fetchStatus: 'idle',
  refetch: vi.fn(),
  isFetching: false,
  failureCount: 0,
  isFetched: true,
  isFetchedAfterMount: true,
  isFetchingNextPage: false,
  isFetchingPreviousPage: false,
  isInitialLoading: false,
  isPaused: false,
  isPlaceholderData: false,
  isRefetchError: false,
  isRefetching: false,
  dataUpdatedAt: 0,
  errorUpdatedAt: 0,
  ...overrides,
}) as UseQueryResult<T, Error>;

const createMutationResult = <TData, TVariables>(
  overrides: Partial<UseMutationResult<TData, Error, TVariables, unknown>> = {},
) => ({
  mutate: vi.fn(),
  mutateAsync: vi.fn().mockResolvedValue(undefined),
  isPending: false,
  reset: vi.fn(),
  data: undefined,
  error: null,
  isError: false,
  isIdle: false,
  isPaused: false,
  isSuccess: true,
  status: 'success',
  failureCount: 0,
  variables: undefined,
  context: undefined,
  submittedAt: 0,
  ...overrides,
}) as UseMutationResult<TData, Error, TVariables, unknown>;

vi.mock('@/hooks/useConfiguracoesUsuarios', () => {
  const hooks = {
    useConfiguracoesUsuarios: vi.fn(),
    useCreateConfiguracaoUsuario: vi.fn(),
    useUpdateConfiguracaoUsuario: vi.fn(),
    useResetConfiguracaoUsuarioSenha: vi.fn(),
    useConfiguracoesUsuarioPermissoes: vi.fn(),
    useSetConfiguracoesUsuarioPermissoes: vi.fn(),
    useUsuariosPaginationInfo: vi.fn(),
  };
  return {
    __esModule: true,
    ...hooks,
  };
});

vi.mock('@/hooks/useConfiguracoesPermissoes', () => {
  const hooks = {
    useConfiguracoesPermissoes: vi.fn(),
    useConfiguracoesRoles: vi.fn(),
    useConfiguracoesRolePermissoes: vi.fn(),
    useCreateConfiguracaoPermissao: vi.fn(),
    useSetConfiguracoesRolePermissoes: vi.fn(),
    usePermissionsPaginationInfo: vi.fn(),
  };
  return {
    __esModule: true,
    ...hooks,
  };
});

const usuariosHooks = vi.mocked(usuariosModule);
const permissoesHooks = vi.mocked(permissoesModule);

const sampleUsuarios: PaginatedCollection<ConfiguracaoUsuario> = {
  data: [{ id: 1, nome: 'Usuário', email: 'user@example.com', papel: 'admin', ativo: true }],
  pagination: { page: 1, limit: 10, total: 1 },
};

const samplePermissoes: PaginatedCollection<PermissionSummary> = {
  data: [
    { name: 'geral.visualizar', description: 'Pode visualizar' },
    { name: 'geral.editar', description: 'Pode editar' },
  ],
  pagination: { page: 1, limit: 50, total: 2 },
};

const defaultUserPermissions: UsuarioPermissions = ['geral.visualizar'];

const setupUsuariosMocks = () => {
  usuariosHooks.useConfiguracoesUsuarios.mockReturnValue(
    createQueryResult<PaginatedCollection<ConfiguracaoUsuario>>({ data: sampleUsuarios }),
  );
  usuariosHooks.useUsuariosPaginationInfo.mockReturnValue({ total: 1, totalPages: 1, page: 1, limit: 10 });
  usuariosHooks.useCreateConfiguracaoUsuario.mockReturnValue(createMutationResult());
  usuariosHooks.useUpdateConfiguracaoUsuario.mockReturnValue(createMutationResult());
  usuariosHooks.useResetConfiguracaoUsuarioSenha.mockReturnValue(createMutationResult());
  usuariosHooks.useSetConfiguracoesUsuarioPermissoes.mockReturnValue(createMutationResult());
  usuariosHooks.useConfiguracoesUsuarioPermissoes.mockImplementation((userId: number | null) =>
    createQueryResult<UsuarioPermissions>({ data: userId ? defaultUserPermissions : [] }),
  );
};

const setupPermissoesMocks = () => {
  permissoesHooks.useConfiguracoesPermissoes.mockReturnValue(
    createQueryResult<PaginatedCollection<PermissionSummary>>({ data: samplePermissoes }),
  );
  permissoesHooks.usePermissionsPaginationInfo.mockReturnValue({ total: 2, totalPages: 1, page: 1, limit: 50 });
  permissoesHooks.useConfiguracoesRoles.mockReturnValue(createQueryResult<string[]>({ data: ['admin'] }));
  permissoesHooks.useConfiguracoesRolePermissoes.mockReturnValue(
    createQueryResult<UsuarioPermissions>({ data: defaultUserPermissions }),
  );
  permissoesHooks.useSetConfiguracoesRolePermissoes.mockReturnValue(createMutationResult());
  permissoesHooks.useCreateConfiguracaoPermissao.mockReturnValue(createMutationResult());
};

describe('UsuariosTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupUsuariosMocks();
    setupPermissoesMocks();
  });

  it('renderiza tabela de usuários e permite abrir permissões', async () => {
    const user = userEvent.setup();
    render(<UsuariosTab />);

    expect(screen.getByText('Usuário')).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: /perm/i });
    await act(async () => {
      fireEvent.click(buttons[0]);
    });

    expect(screen.getByText('geral.visualizar')).toBeInTheDocument();
  });

  it('exibe estado de carregamento', () => {
    usuariosHooks.useConfiguracoesUsuarios.mockReturnValue(
      createQueryResult<PaginatedCollection<ConfiguracaoUsuario>>({ isLoading: true, isSuccess: false, status: 'pending' }),
    );

    render(<UsuariosTab />);

    expect(screen.getByText('Carregando usuários...')).toBeInTheDocument();
  });
});

describe('PapeisTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupPermissoesMocks();
  });

  it('mostra permissões agrupadas por papel', () => {
    render(<PapeisTab />);

    expect(screen.getAllByText('geral.visualizar').length).toBeGreaterThan(0);
    expect(screen.getAllByText('geral.editar').length).toBeGreaterThan(0);
  });
});

describe('PermissoesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupPermissoesMocks();
  });

  it('renderiza lista de permissões com paginação', () => {
    render(<PermissoesTab />);

    expect(screen.getAllByText('geral.visualizar').length).toBeGreaterThan(0);
    expect(screen.getAllByText('geral.editar').length).toBeGreaterThan(0);
  });

  it('mostra mensagem de carregamento', () => {
    permissoesHooks.useConfiguracoesPermissoes.mockReturnValue(
      createQueryResult<PaginatedCollection<PermissionSummary>>({ isLoading: true, isSuccess: false, status: 'pending' }),
    );

    render(<PermissoesTab />);

    expect(screen.getByText('Carregando permissões...')).toBeInTheDocument();
  });
});
