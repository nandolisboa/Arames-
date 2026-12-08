import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro inesperado na interface:', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="session-loading" role="alert">
        <div className="card error-boundary-card">
          <h2>Algo deu errado</h2>
          <p>
            Ocorreu um erro inesperado ao exibir a tela. Recarregue a página para
            continuar.
          </p>
          <button
            className="btn"
            type="button"
            onClick={() => window.location.reload()}
          >
            Recarregar página
          </button>
        </div>
      </main>
    );
  }
}
