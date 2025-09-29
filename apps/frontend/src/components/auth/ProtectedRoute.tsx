import { ReactNode, useMemo } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

interface ProtectedRouteProps {
  children: ReactNode;
  adminOnly?: boolean;
  permissions?: string[];
  fallback?: ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  adminOnly = false,
  permissions,
  fallback,
}) => {
  const { user, loading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const grantedPermissions = useMemo(
    () => (Array.isArray(user?.permissions) ? user.permissions : []),
    [user?.permissions]
  );

  const hasRequiredPermissions = useMemo(() => {
    if (!permissions || permissions.length === 0) {
      return true;
    }

    if (grantedPermissions.length === 0) {
      return false;
    }

    return permissions.every((permission) => grantedPermissions.includes(permission));
  }, [permissions, grantedPermissions]);

  const isResolvingPermissions = !!permissions && !Array.isArray(user?.permissions);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-primary/5 via-secondary/5 to-accent/5">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <h3 className="text-lg font-semibold text-primary mb-2">Instituto Move Marias</h3>
          <p className="text-muted-foreground">Carregando sistema...</p>
        </div>
      </div>
    );
  }

  if (isResolvingPermissions) {
    return fallback ? <>{fallback}</> : null;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <h1 className="text-3xl font-bold mb-4">Assist Move</h1>
        <p className="text-muted-foreground mb-6 text-center max-w-md">
          Sistema de gestão do Instituto Move Marias. Faça login para acessar o dashboard.
        </p>
        <button
          onClick={() => navigate('/auth')}
          data-testid="login-button"
          className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-primary-foreground hover:opacity-90"
        >
          Entrar
        </button>
      </div>
    );
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  if (!hasRequiredPermissions) {
    if (fallback) {
      return <>{fallback}</>;
    }
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  return <>{children}</>;
};
