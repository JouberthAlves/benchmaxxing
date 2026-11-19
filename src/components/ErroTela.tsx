import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
  /** "Voltar ao Ranking": quem usa decide como voltar (o App troca de aba, o que remonta a tela). */
  aoVoltar: () => void;
}

interface Estado {
  erro: boolean;
}

/**
 * ErrorBoundary de uma tela: se ela quebrar (um dado inesperado, por exemplo), aparece uma mensagem
 * curta com "Voltar ao Ranking" em vez da tela em branco.
 */
export class ErroTela extends Component<Props, Estado> {
  state: Estado = { erro: false };

  static getDerivedStateFromError(): Estado {
    return { erro: true };
  }

  componentDidCatch(erro: unknown, info: ErrorInfo) {
    console.error('Erro na tela', erro, info.componentStack);
  }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="tela erro-tela" role="alert">
        <p className="erro-tela-texto">Algo deu errado nesta tela.</p>
        <div className="botoes">
          <Button type="button" onClick={this.props.aoVoltar}>
            Voltar ao Ranking
          </Button>
        </div>
      </div>
    );
  }
}
