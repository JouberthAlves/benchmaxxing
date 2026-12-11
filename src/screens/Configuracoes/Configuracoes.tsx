import { EscolhaTema } from '../MeuPc/EscolhaTema';
import { EscolhaBateria } from './EscolhaBateria';
import './Configuracoes.css';

/**
 * Aba Configurações (v0.10.0, pedido do usuário): a aparência (o tema), o mesmo bloco que ficava no
 * fim do Meu PC. v0.12.0 (escolha "B" do canvas): o bloco "Bateria de testes" acima do "Tema".
 */
export function Configuracoes() {
  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Configurações</h1>
          <p className="tela-sub">A bateria de testes e a aparência do app. Vale na hora e fica salvo no seu perfil.</p>
        </div>
      </div>

      <EscolhaBateria />
      <EscolhaTema />
    </div>
  );
}
