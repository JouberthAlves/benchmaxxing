import { EscolhaTema } from '../MeuPc/EscolhaTema';
import { DicasIaConfig } from './DicasIaConfig';
import { EscolhaBateria } from './EscolhaBateria';
import './Configuracoes.css';

/**
 * Aba Configurações (v0.10.0, pedido do usuário): a aparência (o tema), o mesmo bloco que ficava no
 * fim do Meu PC. v0.12.0 (escolha "B" do canvas): o bloco "Bateria de testes" acima do "Tema".
 * v0.14.0: o bloco "Dicas com IA (opcional)" no fim (só funciona no desktop).
 */
export function Configuracoes() {
  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Configurações</h1>
          <p className="tela-sub">A bateria de testes, a aparência do app e as dicas com IA. Vale na hora e fica salvo.</p>
        </div>
      </div>

      <EscolhaBateria />
      <EscolhaTema />
      <DicasIaConfig />
    </div>
  );
}
