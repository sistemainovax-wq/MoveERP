import { render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../sidebar';

const mockUseAuth = vi.fn();

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth()
}));

describe('Sidebar permissions', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  const renderSidebar = () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    const navigations = screen.getAllByTestId('mobile-navigation');
    return navigations[navigations.length - 1];
  };

  it('renders admin-only items when the user is admin', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 1, nome: 'Admin', papel: 'admin' },
      isAdmin: true,
      isAuthenticated: true,
      loading: false
    });

    const navigation = renderSidebar();

    const navUtils = within(navigation);
    expect(navUtils.getByTestId('menu-relatorios')).toBeInTheDocument();
    expect(navUtils.getByRole('link', { name: 'Analytics' })).toBeInTheDocument();
    expect(navUtils.getByRole('link', { name: 'Configurações' })).toBeInTheDocument();
  });

  it('hides admin-only items for colaboradores', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 2, nome: 'Colaboradora', papel: 'user' },
      isAdmin: false,
      isAuthenticated: true,
      loading: false
    });

    const navigation = renderSidebar();
    const navUtils = within(navigation);
    console.log('useAuth result', mockUseAuth.mock.results[0]?.value, 'calls', mockUseAuth.mock.calls.length);

    expect(navUtils.getByTestId('menu-dashboard')).toBeInTheDocument();
    await waitFor(() => {
      expect(navUtils.queryByTestId('menu-relatorios')).not.toBeInTheDocument();
      expect(navUtils.queryByRole('link', { name: 'Analytics' })).not.toBeInTheDocument();
      expect(navUtils.queryByRole('link', { name: 'Configurações' })).not.toBeInTheDocument();
    });
    expect(navUtils.getByText('Feed')).toBeInTheDocument();
    expect(navUtils.queryByText('Novo Cadastro')).not.toBeInTheDocument();
  });
});
