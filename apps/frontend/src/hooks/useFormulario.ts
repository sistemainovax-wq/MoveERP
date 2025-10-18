import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  listFormulariosBeneficiaria,
  createFormulario,
  updateFormulario
} from '@/services/api/formularios';
import type { ApiResponse } from '@/types/api';
import useAutosave from './useAutosave';

const cloneValue = <T,>(value: T): T => {
  const globalClone = (globalThis as unknown as { structuredClone?: (input: any) => any }).structuredClone;
  if (typeof globalClone === 'function') {
    return globalClone(value);
  }
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
};

interface UseFormularioAutosaveOptions {
  enabled?: boolean;
  debounceMs?: number;
}

interface UseFormularioOptions<T> {
  tipo: string;
  beneficiariaId?: number | null;
  initialData: T;
  mapFromApi?: (dados: unknown, beneficiariaId?: number | null) => T;
  mapToApi?: (formData: T) => Record<string, unknown>;
  draftKey?: string;
  autosaveOptions?: UseFormularioAutosaveOptions;
}

interface UseFormularioResult<T> {
  formData: T;
  setFormData: React.Dispatch<React.SetStateAction<T>>;
  registroId: number | null;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  save: (override?: Partial<T>) => Promise<ApiResponse<any> | undefined>;
  reload: () => Promise<void>;
  clearDraft: () => void;
  restoreDraft: () => boolean;
  hasDraft: boolean;
  draftRestored: boolean;
  hydrate: (registroId: number | null, dados?: unknown) => void;
}

export function useFormulario<T>({
  tipo,
  beneficiariaId,
  initialData,
  mapFromApi,
  mapToApi,
  draftKey,
  autosaveOptions
}: UseFormularioOptions<T>): UseFormularioResult<T> {
  const baseFactory = useCallback(() => cloneValue(initialData), [initialData]);
  const [formData, setFormData] = useState<T>(baseFactory);
  const [registroId, setRegistroId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autosave = draftKey
    ? useAutosave<T>({
        key: draftKey,
        data: formData,
        enabled: autosaveOptions?.enabled ?? true,
        debounceMs: autosaveOptions?.debounceMs
      })
    : undefined;

  const autosaveRef = useRef(autosave);
  useEffect(() => {
    autosaveRef.current = autosave;
  }, [autosave]);

  const applyFromApi = useCallback(
    (dados: unknown) => {
      if (typeof mapFromApi === 'function') {
        return mapFromApi(dados, beneficiariaId);
      }
      const base = baseFactory();
      if (dados && typeof dados === 'object') {
        return { ...base, ...(dados as Record<string, unknown>) } as T;
      }
      return base;
    },
    [mapFromApi, beneficiariaId, baseFactory]
  );

  const mapToApiSafe = useCallback(
    (data: T) => {
      if (typeof mapToApi === 'function') {
        return mapToApi(data);
      }
      return { dados: data as unknown };
    },
    [mapToApi]
  );

  const hydrate = useCallback(
    (id: number | null, dados?: unknown) => {
      setRegistroId(id ?? null);
      if (id === null) {
        setFormData(baseFactory());
        return;
      }
      setFormData(applyFromApi(dados));
    },
    [applyFromApi, baseFactory]
  );

  const reload = useCallback(async () => {
    if (!beneficiariaId || Number.isNaN(beneficiariaId)) {
      setRegistroId(null);
      setFormData(baseFactory());
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const response = await listFormulariosBeneficiaria(beneficiariaId, {
        tipo,
        page: 1,
        limit: 1
      });

      const registrosRaw = response.data;
      const registros = Array.isArray(registrosRaw?.data)
        ? registrosRaw.data
        : Array.isArray(registrosRaw)
          ? registrosRaw
          : [];

      if (registros.length > 0) {
        const registro = registros[0];
        const dados = (registro?.dados ?? {}) as unknown;
        setRegistroId(typeof registro?.id === 'number' ? registro.id : Number(registro?.id) || null);
        setFormData(applyFromApi(dados));
      } else {
        setRegistroId(null);
        setFormData(baseFactory());
        if (autosaveRef.current?.hasDraft && !autosaveRef.current.restored) {
          autosaveRef.current.restore(setFormData as unknown as (value: T) => void);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar formulário';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [applyFromApi, baseFactory, beneficiariaId, tipo]);

  useEffect(() => {
    reload();
  }, [reload]);

  const save = useCallback(
    async (override?: Partial<T>) => {
      if (!beneficiariaId || Number.isNaN(beneficiariaId)) {
        setError('Beneficiária inválida');
        return undefined;
      }
      setIsSaving(true);
      setError(null);
      const nextData: T =
        override && typeof formData === 'object'
          ? ({ ...(formData as Record<string, unknown>), ...(override as Record<string, unknown>) } as T)
          : formData;
      const payload = mapToApiSafe(nextData);

      try {
        let response: ApiResponse<any>;
        if (registroId) {
          response = await updateFormulario(tipo, registroId, payload);
        } else {
          response = await createFormulario(tipo, {
            beneficiaria_id: beneficiariaId,
            ...payload
          });
          if (response.success && response.data && typeof (response.data as any)?.id === 'number') {
            setRegistroId((response.data as any).id);
          }
        }

        if (response.success) {
          autosaveRef.current?.clear();
        }
        return response;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao salvar formulário';
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [beneficiariaId, formData, mapToApiSafe, registroId, tipo]
  );

  const clearDraft = useCallback(() => {
    autosaveRef.current?.clear();
  }, []);

  const restoreDraft = useCallback(() => {
    if (!autosaveRef.current) return false;
    return autosaveRef.current.restore(setFormData as unknown as (value: T) => void);
  }, []);

  const hasDraft = autosave?.hasDraft ?? false;
  const draftRestored = autosave?.restored ?? false;

  return useMemo(
    () => ({
      formData,
      setFormData,
      registroId,
      isLoading,
      isSaving,
      error,
      save,
      reload,
      clearDraft,
      restoreDraft,
      hasDraft,
      draftRestored,
      hydrate
    }),
    [
      clearDraft,
      draftRestored,
      error,
      formData,
      hasDraft,
      isLoading,
      isSaving,
      registroId,
      reload,
      hydrate,
      restoreDraft,
      save
    ]
  );
}

export default useFormulario;
