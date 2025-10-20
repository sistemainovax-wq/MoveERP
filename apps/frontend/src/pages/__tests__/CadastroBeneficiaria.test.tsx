import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi, describe, it, beforeEach, expect } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useEffect, type ComponentProps } from 'react';

vi.mock('@/hooks/useBeneficiariaForm', () => ({
  useBeneficiariaForm: vi.fn(),
}));

vi.mock('@/components/ui/input', () => ({
  Input: ({ onChange, ...props }: ComponentProps<'input'>) => (
    <input onChange={onChange} {...props} />
  ),
}));

import CadastroBeneficiaria from '../CadastroBeneficiaria';
import { useBeneficiariaForm } from '@/hooks/useBeneficiariaForm';

describe('CadastroBeneficiaria page', () => {
  const useBeneficiariaFormMock = vi.mocked(useBeneficiariaForm);

  const createHookReturn = () => ({
    formData: {
      nome_completo: '',
      cpf: '',
      rg: '',
      orgao_emissor_rg: '',
      data_emissao_rg: '',
      data_nascimento: '',
      endereco: '',
      bairro: '',
      cep: '',
      cidade: '',
      estado: '',
      nis: '',
      contato1: '',
      contato2: '',
      referencia: '',
      data_inicio_instituto: '2024-01-01',
      programa_servico: '',
    },
    fieldErrors: {},
    error: null,
    success: false,
    successMessage: null,
    loading: false,
    loadingCEP: false,
    cepError: null,
    handleInputChange: vi.fn(),
    onBlurValidate: vi.fn(),
    handleSubmit: vi.fn(),
    handleCepBlur: vi.fn(),
  });

  let hookReturn: ReturnType<typeof createHookReturn>;

  beforeEach(() => {
    vi.clearAllMocks();
    hookReturn = createHookReturn();
    useBeneficiariaFormMock.mockReturnValue(hookReturn as any);
  });

  const renderWithRouter = () => {
    let currentPath = '/cadastro-beneficiaria';

    const LocationObserver = () => {
      const location = useLocation();
      useEffect(() => {
        currentPath = location.pathname;
      }, [location.pathname]);
      return null;
    };

    const utils = render(
      <MemoryRouter initialEntries={[currentPath]}>
        <LocationObserver />
        <CadastroBeneficiaria />
      </MemoryRouter>
    );

    return { getPath: () => currentPath, ...utils };
  };

  it('renders layout and calls submit handler', () => {
    const { container } = renderWithRouter();

    expect(screen.getByText('Nova Beneficiária')).toBeInTheDocument();

    const form = container.querySelector('form');
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    expect(hookReturn.handleSubmit).toHaveBeenCalled();
    expect(useBeneficiariaForm).toHaveBeenCalledWith(expect.objectContaining({ onSuccess: expect.any(Function) }));
  });

  it('propagates input changes to hook handlers', async () => {
    renderWithRouter();

    fireEvent.change(screen.getByLabelText('Nome Completo *'), { target: { value: 'Fulana' } });

    fireEvent.blur(screen.getByLabelText('CPF *'), { target: { value: '123.456.789-01' } });
    expect(hookReturn.onBlurValidate).toHaveBeenCalledWith('cpf', '123.456.789-01');
  });

  it('shows messages based on hook state', async () => {
    useBeneficiariaFormMock.mockReturnValue({
      ...hookReturn,
      success: true,
      successMessage: 'Tudo certo',
    } as any);

    const { getPath } = renderWithRouter();

    expect(screen.getByTestId('success-message')).toHaveTextContent('Tudo certo');
    fireEvent.click(screen.getByTestId('voltar-lista'));
    await waitFor(() => {
      expect(getPath()).toBe('/beneficiarias');
    });
  });

  it('displays error alert when hook sets error', () => {
    useBeneficiariaFormMock.mockReturnValue({
      ...hookReturn,
      error: 'Erro ao salvar',
    } as any);

    renderWithRouter();

    expect(screen.getByTestId('error-message')).toHaveTextContent('Erro ao salvar');
  });
});
