import { useRef, useState } from 'react';
import { CampoNumero, CampoSelect } from '../../components/Campo';
import { Button } from '@/components/ui/button';
import { Aviso } from '../../components/Aviso';
import { Painel } from '../../components/Painel';
import { AcompanharJogoDialogo, PararDeAcompanharDialogo } from '../../components/jogos/DialogosJogos';
import { basePecas, CERTIFICACOES, type PecaBase } from '../../data/exemplo';
import { descricaoJogo } from '../../domain/jogos';
import {
  AVISO_DDR5,
  chaveDisco,
  comPecaDaBase,
  detalhePeca,
  detalheRam,
  ERRO_WATTS,
  foraDaBase,
  lerWatts,
  nomeFonte,
  nomeRam,
} from '../../domain/pecas';
import type { SpecsPerfil, TipoPeca } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma } from '../../platform/plataforma';
import { BuscaPeca } from './BuscaPeca';
import '../../components/jogos/jogos.css';
import './MeuPc.css';

interface ItemPc {
  chave: string;
  tipo: TipoPeca;
  rotulo: string;
  nome: string;
  detalhe: string;
  /** v0.7.0: peça lida do PC que não casou com a base (ainda sem desempenho pra nota). */
  fora: boolean;
}

function itensDe(s: SpecsPerfil): ItemPc[] {
  const fora = (nome: string, tipo: TipoPeca) => foraDaBase(nome, tipo, basePecas);
  return [
    { chave: 'cpu', tipo: 'cpu', rotulo: 'CPU', nome: s.cpu.nome, detalhe: detalhePeca(s.cpu), fora: fora(s.cpu.nome, 'cpu') },
    { chave: 'gpu', tipo: 'gpu', rotulo: 'GPU', nome: s.gpu.nome, detalhe: detalhePeca(s.gpu), fora: fora(s.gpu.nome, 'gpu') },
    {
      chave: 'placa',
      tipo: 'placa',
      rotulo: 'Placa-mãe',
      nome: s.placa?.nome ?? 'Não sei',
      detalhe: s.placa ? detalhePeca(s.placa) : 'Escolha na base quando souber.',
      fora: s.placa ? fora(s.placa.nome, 'placa') : false,
    },
    {
      chave: 'ram',
      tipo: 'ram',
      rotulo: 'RAM',
      nome: nomeRam(s.ram),
      detalhe: detalheRam(s.ram),
      fora: fora(nomeRam(s.ram), 'ram'),
    },
    ...s.armazenamento.map((a, i) => ({
      chave: chaveDisco(i),
      tipo: 'armazenamento' as const,
      rotulo: 'Armazenamento',
      nome: a.nome,
      detalhe: a.tipo,
      fora: fora(a.nome, 'armazenamento'),
    })),
  ];
}

export function MeuPc() {
  const { perfil, atualizarPerfil, abrirBoasVindas, abrirPreparacao } = usePerfil();
  const specs = perfil.specs;
  const [aberta, setAberta] = useState<string | null>(null);
  const acompanharRef = useRef<HTMLButtonElement>(null);
  // O campo guarda o texto digitado (pode estar vazio ou errado no meio da edição); o perfil só
  // recebe watts válidos (100 a 2000) ou null ("Não sei"). "0" nunca é gravado.
  const [watts, setWatts] = useState(specs.fonte ? String(specs.fonte.watts) : '');
  // A certificação fica guardada aqui enquanto a fonte for "Não sei" (sem watts não há fonte no perfil).
  const [certificacao, setCertificacao] = useState(specs.fonte?.certificacao ?? '80 Plus');
  const lidos = lerWatts(watts);
  const plataforma = usePlataforma();
  const [lendo, setLendo] = useState(false);
  const [avisoLeitura, setAvisoLeitura] = useState('');

  /**
   * "Ler do PC de novo" (desktop): troca CPU, GPU, placa, RAM e discos pelo que o Windows informa,
   * já casados com a base. A fonte fica como está (o PC não sabe os watts); placa que não deu pra
   * ler mantém a escolhida.
   */
  function lerDoPc() {
    setLendo(true);
    setAvisoLeitura('');
    void plataforma
      .lerSpecsDoPc()
      .then((lidas) => {
        if (!lidas) {
          setAvisoLeitura('Não deu pra ler as peças deste PC. Escolha cada uma na base.');
          return;
        }
        mudarSpecs((s) => ({ ...lidas, placa: lidas.placa ?? s.placa, fonte: s.fonte }));
        setAvisoLeitura('Peças lidas do PC e atualizadas.');
      })
      .catch(() => setAvisoLeitura('Não deu pra ler as peças deste PC. Escolha cada uma na base.'))
      .finally(() => setLendo(false));
  }

  /** Qualquer troca de peça tira o selo EXEMPLO: o PC já não é o de exemplo. */
  function mudarSpecs(mudar: (s: SpecsPerfil) => SpecsPerfil) {
    atualizarPerfil((p) => ({ ...p, specs: mudar(p.specs), specsDeExemplo: false }));
  }

  function trocar(chave: string, peca: PecaBase) {
    if (chave === 'fonte') {
      const novosWatts = peca.watts ?? (typeof lidos === 'number' ? lidos : null);
      const novaCertificacao = peca.certificacao ?? certificacao;
      if (novosWatts !== null) setWatts(String(novosWatts));
      setCertificacao(novaCertificacao);
      mudarSpecs((s) => ({
        ...s,
        fonte: novosWatts !== null ? { watts: novosWatts, certificacao: novaCertificacao } : s.fonte,
      }));
    } else {
      mudarSpecs((s) => comPecaDaBase(s, chave, peca));
    }
    setAberta(null);
  }

  function mudarWatts(texto: string) {
    setWatts(texto);
    const n = lerWatts(texto);
    if (n === 'invalido') return;
    mudarSpecs((s) => ({ ...s, fonte: n === null ? null : { watts: n, certificacao } }));
  }

  function mudarCertificacao(c: string) {
    setCertificacao(c);
    if (specs.fonte) mudarSpecs((s) => ({ ...s, fonte: s.fonte ? { ...s.fonte, certificacao: c } : null }));
  }

  const itens = itensDe(specs);
  const textoFonte = nomeFonte(specs.fonte);

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Meu PC</h1>
          <p className="tela-sub">
            No app de desktop as peças são lidas sozinhas. No navegador, você escolhe cada uma na base.
          </p>
        </div>
        <div className="meupc-topo">
          <p className="meupc-ddr4">Por enquanto só DDR4.</p>
          {plataforma.tipo === 'desktop' ? (
            <Button type="button" variant="outline" onClick={lerDoPc} disabled={lendo} aria-busy={lendo}>
              {lendo ? 'Lendo as peças…' : 'Ler do PC de novo'}
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={abrirPreparacao}>
            Preparar a bateria
          </Button>
          <Button type="button" variant="outline" onClick={abrirBoasVindas}>
            Ver a boas-vindas de novo
          </Button>
        </div>
      </div>
      <p className="meupc-leitura" role="status">
        {avisoLeitura}
      </p>

      {specs.ram.ddr === 'DDR5' ? <Aviso>{AVISO_DDR5}</Aviso> : null}

      <Painel titulo="Peças" exemplo={Boolean(perfil.specsDeExemplo)}>
        <ul className="meupc-lista">
          {itens.map((item) => {
            const idBusca = `busca-${item.chave}`;
            return (
              <li key={item.chave} className="meupc-item">
                <div className="meupc-linha">
                  <span className="meupc-rotulo">{item.rotulo}</span>
                  <span className="meupc-peca">
                    <span className="meupc-nome">
                      {item.nome}
                      {item.fora ? (
                        <span className="etiqueta etiqueta--aviso meupc-fora" title="Esta peça ainda não está na base de peças">
                          fora da base
                        </span>
                      ) : null}
                    </span>
                    <span className="meupc-detalhe">{item.detalhe}</span>
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-expanded={aberta === item.chave}
                    aria-controls={aberta === item.chave ? idBusca : undefined}
                    aria-label={`Trocar peça: ${item.rotulo}`}
                    onClick={() => setAberta(aberta === item.chave ? null : item.chave)}
                  >
                    Trocar peça
                  </Button>
                </div>
                {aberta === item.chave ? (
                  <BuscaPeca
                    id={idBusca}
                    tipo={item.tipo}
                    rotuloTipo={item.rotulo}
                    nomeAtual={item.nome}
                    foraDaBase={item.fora}
                    aoEscolher={(p) => trocar(item.chave, p)}
                  />
                ) : null}
              </li>
            );
          })}

          <li className="meupc-item">
            <div className="meupc-linha">
              <span className="meupc-rotulo">Fonte</span>
              <span className="meupc-peca">
                <span className="meupc-nome">{textoFonte}</span>
                <span className="meupc-detalhe">Edite os watts e a certificação se não bater com a sua.</span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={aberta === 'fonte'}
                aria-controls={aberta === 'fonte' ? 'busca-fonte' : undefined}
                aria-label="Editar: Fonte"
                onClick={() => setAberta(aberta === 'fonte' ? null : 'fonte')}
              >
                Editar
              </Button>
            </div>
            <div className="meupc-fonte-campos">
              <CampoNumero
                rotulo="Watts"
                unidade="W"
                valor={watts}
                aoMudar={mudarWatts}
                dica="Deixe vazio se não souber."
                erro={lidos === 'invalido' ? ERRO_WATTS : undefined}
                erroAlerta
              />
              <CampoSelect
                rotulo="Certificação"
                valor={certificacao}
                aoMudar={mudarCertificacao}
                opcoes={CERTIFICACOES.map((c) => ({ valor: c, rotulo: c }))}
              />
            </div>
            {aberta === 'fonte' ? (
              <BuscaPeca
                id="busca-fonte"
                tipo="fonte"
                rotuloTipo="Fonte"
                nomeAtual={specs.fonte ? textoFonte : ''}
                aoEscolher={(p) => trocar('fonte', p)}
              />
            ) : null}
          </li>
        </ul>
      </Painel>

      <Painel titulo="Jogos acompanhados" acoes={<AcompanharJogoDialogo tamanho="sm" botaoRef={acompanharRef} />}>
        {perfil.jogos.length === 0 ? (
          <p className="mudo">Nenhum jogo acompanhado. Os jogos ficam fora da nota.</p>
        ) : (
          <ul className="jogos-lista">
            {perfil.jogos.map((j, i) => (
              <li key={j.id} className="jogo-bloco meupc-jogo" style={{ animationDelay: `${i * 40}ms` }}>
                <span className="meupc-peca">
                  <span className="meupc-nome">{j.nome}</span>
                  <span className="meupc-detalhe">{descricaoJogo(j, j.trecho)}</span>
                </span>
                <PararDeAcompanharDialogo jogo={j} focarDepois={() => acompanharRef.current?.focus()} />
              </li>
            ))}
          </ul>
        )}
      </Painel>
    </div>
  );
}
