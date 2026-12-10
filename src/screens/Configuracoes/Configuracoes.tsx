import { EscolhaTema } from '../MeuPc/EscolhaTema';

/**
 * Aba Configurações (v0.10.0, pedido do usuário): por enquanto só a aparência (o tema). O bloco é o
 * mesmo que ficava no fim do Meu PC.
 */
export function Configuracoes() {
  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Configurações</h1>
          <p className="tela-sub">Aparência do app. Vale na hora e fica salvo no seu perfil.</p>
        </div>
      </div>

      <EscolhaTema />
    </div>
  );
}
