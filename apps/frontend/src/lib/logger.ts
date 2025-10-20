// Serviço centralizado de logging e monitoramento
export interface LogLevel {
  ERROR: 'error';
  WARN: 'warn';
  INFO: 'info';
  DEBUG: 'debug';
}

export interface LogContext {
  userId?: string;
  page?: string;
  action?: string;
  timestamp?: string;
  userAgent?: string;
  url?: string;
}

const resolveRuntimeEnv = () => {
  try {
    if (typeof import.meta !== 'undefined' && (import.meta as any)?.env) {
      return (import.meta as any).env as Record<string, unknown>;
    }
  } catch {
    // noop
  }
  if (typeof process !== 'undefined') {
    return process.env as Record<string, unknown>;
  }
  return {} as Record<string, unknown>;
};

const runtimeEnv = resolveRuntimeEnv();
const isBrowser = typeof window !== 'undefined';

class Logger {
  private isDevelopment =
    (typeof runtimeEnv?.DEV === 'boolean'
      ? runtimeEnv.DEV
      : typeof runtimeEnv?.DEV === 'string'
        ? runtimeEnv.DEV.toLowerCase() === 'true'
        : false)
    || runtimeEnv?.MODE === 'development'
    || (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development');
  private apiUrl = (runtimeEnv?.VITE_API_BASE_URL as string | undefined)
    || (runtimeEnv?.VITE_API_URL as string | undefined)
    || (typeof process !== 'undefined' ? process.env?.VITE_API_BASE_URL || process.env?.VITE_API_URL : undefined);

  private async sendToMonitoring(
    level: keyof LogLevel,
    message: string,
    context?: LogContext,
    error?: unknown
  ) {
    // Em produção, enviar para serviço de monitoramento (Sentry, LogRocket, etc.)
    if (!this.isDevelopment && this.apiUrl && isBrowser) {
      try {
        const logData = {
          level,
          message,
          timestamp: new Date().toISOString(),
          context: {
            ...context,
            url: isBrowser ? window.location.href : undefined,
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
          },
          error: error instanceof Error ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
          } : error,
        };

        // Aqui seria integração com Sentry ou outro serviço
        console.log('📊 Log enviado para monitoramento:', logData);
        
        // Alternativa: enviar para endpoint próprio de logs
        // await fetch('/api/logs', {
        //   method: 'POST',
        //   headers: { 'Content-Type': 'application/json' },
        //   body: JSON.stringify(logData)
        // });
      } catch (err) {
        console.error('Erro ao enviar log para monitoramento:', err);
      }
    }
  }

  error(message: string, error?: unknown, context?: LogContext) {
    console.error(`🚨 [ERROR] ${message}`, error);
    this.sendToMonitoring('ERROR', message, context, error);
  }

  warn(message: string, context?: LogContext) {
    console.warn(`⚠️ [WARN] ${message}`);
    this.sendToMonitoring('WARN', message, context);
  }

  info(message: string, context?: LogContext) {
    if (this.isDevelopment) {
      console.info(`ℹ️ [INFO] ${message}`);
    }
    this.sendToMonitoring('INFO', message, context);
  }

  debug(message: string, data?: any) {
    if (this.isDevelopment) {
      console.debug(`🐛 [DEBUG] ${message}`, data);
    }
  }

  // Método específico para rastrear ações do usuário
  trackUserAction(action: string, details?: Record<string, any>) {
    const page = isBrowser ? window.location.pathname : undefined;
    this.info(`Ação do usuário: ${action}`, {
      action,
      page,
      ...details
    });
  }

  // Método para rastrear performance
  trackPerformance(name: string, duration: number) {
    this.info(`Performance: ${name} levou ${duration}ms`);
  }
}

export const logger = new Logger();

// Hook personalizado para facilitar uso nos componentes
export const useLogger = () => {
  const logWithContext = (level: keyof LogLevel, message: string, error?: unknown) => {
    const context: LogContext = {
      page: isBrowser ? window.location.pathname : undefined,
      timestamp: new Date().toISOString(),
    };

    switch (level) {
      case 'ERROR':
        logger.error(message, error, context);
        break;
      case 'WARN':
        logger.warn(message, context);
        break;
      case 'INFO':
        logger.info(message, context);
        break;
      default:
        logger.debug(message, error);
    }
  };

  return {
    logError: (message: string, error?: unknown) => logWithContext('ERROR', message, error),
    logWarn: (message: string) => logWithContext('WARN', message),
    logInfo: (message: string) => logWithContext('INFO', message),
    trackAction: logger.trackUserAction.bind(logger),
    trackPerformance: logger.trackPerformance.bind(logger),
  };
};
