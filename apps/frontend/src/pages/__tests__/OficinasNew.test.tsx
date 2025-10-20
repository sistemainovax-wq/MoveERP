import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OficinasNew from '../OficinasNew';
import * as oficinasHooks from '@/hooks/useOficinas';
import { useQuery } from '@tanstack/react-query';

vi.mock('@/hooks/useOficinas', () => ({
  useOficinas: vi.fn(),
  useCreateOficina: vi.fn(),
  useUpdateOficina: vi.fn(),
  useDeleteOficina: vi.fn(),
  useOficinaResumo: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: vi.fn(),
}));

describe('OficinasNew page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (oficinasHooks.useOficinas as unknown as Mock).mockReturnValue({
      data: { success: true, data: [] },
      isLoading: false,
      isRefetching: false,
      isError: false,
    });
    (oficinasHooks.useCreateOficina as unknown as Mock).mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    (oficinasHooks.useUpdateOficina as unknown as Mock).mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    (oficinasHooks.useDeleteOficina as unknown as Mock).mockReturnValue({ mutate: vi.fn() });
    (oficinasHooks.useOficinaResumo as unknown as Mock).mockReturnValue({ data: { success: true, data: null }, isLoading: false, isError: false });

    (useQuery as unknown as Mock).mockImplementation((options: any) => {
      const key = Array.isArray(options?.queryKey) ? options.queryKey[0] : undefined;
      if (key === 'oficinas') {
        return {
          data: { success: true, data: [] },
          isLoading: false,
          isRefetching: false,
          isError: false,
          error: null,
        };
      }
      if (key === 'projetos') {
        return {
          data: { success: true, data: [] },
          isLoading: false,
          isError: false,
          error: null,
        };
      }
      return { data: { success: true, data: [] } };
    });
  });

  it('renders loading placeholders while fetching', () => {
    (useQuery as unknown as Mock)
      .mockImplementationOnce(() => ({
        data: undefined,
        isLoading: true,
        isRefetching: false,
        isError: false,
        error: null,
      }))
      .mockImplementationOnce(() => ({
        data: { success: true, data: [] },
        isLoading: false,
        isError: false,
        error: null,
      }));

    const { container } = render(
      <MemoryRouter>
        <OficinasNew />
      </MemoryRouter>
    );

    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
  });

  it('shows error alert when loading fails', async () => {
    (useQuery as unknown as Mock)
      .mockImplementationOnce(() => ({
        data: undefined,
        isLoading: false,
        isError: true,
        isRefetching: false,
        error: new Error('Erro de rede'),
      }))
      .mockImplementationOnce(() => ({
        data: { success: true, data: [] },
        isLoading: false,
        isError: false,
        error: null,
      }));

    render(
      <MemoryRouter>
        <OficinasNew />
      </MemoryRouter>
    );

    const alert = await screen.findByTestId('oficinas-error');
    expect(alert).toHaveTextContent('Erro de rede');
  });
});
