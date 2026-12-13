import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { mensagemDeErro } from '../../components/avisos/logicaAvisos';
import { Painel } from '../../components/Painel';
import { ehProvedorIa, PROVEDORES_IA, provedorDoPerfil } from '../../domain/ia/provedor';
import type { ProvedorIa } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma, type StatusIa, type StatusIaPorProvedor } from '../../platform/plataforma';
import {
  avisoDaTrocaProvedor,
  cartoesDosProvedores,
  conferirChaveDigitada,
  dicaCampoChave,
  rotuloCampoChave,
  rotuloChaveSalva,
  TEXTO_CHAVE_CIFRADA,
  TEXTO_O_QUE_VAI_IA,
  TEXTO_SO_DESKTOP_IA,
  textoChaveSalva,
  textoModelo,
} from './chaveIa';

type Mensagem = { erro: boolean; texto: string } | null;

/** v0.15.0: sem chave nenhuma (o status que falhou ao ler conta assim). */
const SEM_CHAVE: StatusIa = { chaveSalva: false, final: null };

/**
 * v0.14.0 (Parte 2): o bloco "Dicas com IA (opcional)" das Configurações. No desktop: colar a chave
 * (campo de senha) e "Salvar"; depois, "Chave salva, termina em ••••abcd", "Testar chave" e "Remover
 * chave", com o texto do custo e do que vai. A chave vai pro processo principal e nunca volta. No
 * navegador, só o aviso de que é no app de desktop.
 * v0.15.0: primeiro a escolha da IA (três cartões de rádio, como a bateria: Anthropic, OpenAI ou Google
 * Gemini, cada cartão dizendo se a chave dele está salva); a escolha fica no perfil (`provedorIa`) e a
 * parte da chave é a do provedor escolhido, com o modelo, o custo e onde criar a chave.
 */
export function DicasIaConfig() {
  const plataforma = usePlataforma();
  const temIa = plataforma.iaStatus !== undefined && plataforma.iaSalvarChave !== undefined;
  return (
    <Painel titulo="Dicas com IA (opcional)">
      <p className="mudo ia-config-texto">
        Na Nota, a IA explica os avisos da rodada, diz o que fazer primeiro, aponta o gargalo e a peça que encaixaria
        melhor no seu PC. Os avisos em si não precisam de chave: eles saem de regras do app.
      </p>
      {temIa ? <ProvedoresIa /> : <p className="ia-config-nota">{TEXTO_SO_DESKTOP_IA}</p>}
    </Painel>
  );
}

/** v0.15.0: a escolha do provedor (no perfil) e, embaixo, a chave do escolhido. */
function ProvedoresIa() {
  const plataforma = usePlataforma();
  const { perfil, atualizarPerfil } = usePerfil();
  const id = useId();
  const provedor = provedorDoPerfil(perfil);
  const [status, setStatus] = useState<StatusIaPorProvedor | null>(null);
  /** v0.15.0: só se a pessoa trocou de provedor aqui; o texto do aviso sai do status na hora de mostrar. */
  const [trocou, setTrocou] = useState(false);
  /** v0.15.0: salvar, testar ou remover em andamento: a escolha do provedor fica travada até acabar. */
  const [chaveOcupada, setChaveOcupada] = useState(false);

  useEffect(() => {
    let ativo = true;
    plataforma.iaStatus?.().then(
      (s) => {
        if (ativo) setStatus(s);
      },
      () => {
        if (ativo) setStatus({ anthropic: SEM_CHAVE, openai: SEM_CHAVE, google: SEM_CHAVE });
      },
    );
    return () => {
      ativo = false;
    };
  }, [plataforma]);

  function escolher(valor: string) {
    if (chaveOcupada || !ehProvedorIa(valor) || valor === provedor) return;
    atualizarPerfil((p) => ({ ...p, provedorIa: valor }));
    setTrocou(true);
  }

  function mudarStatusDe(p: ProvedorIa, novo: StatusIa) {
    setStatus((atual) => (atual ? { ...atual, [p]: novo } : atual));
  }

  const cartoes = cartoesDosProvedores(status);
  // v0.15.0: montado aqui (não guardado), pra acompanhar o salvar, o remover e o status que chega depois.
  const aviso = trocou ? avisoDaTrocaProvedor(provedor, status?.[provedor] ?? null) : '';

  return (
    <>
      <p className="ia-config-pergunta" id={`${id}-pergunta`}>
        Qual IA responde as dicas
      </p>
      <RadioGroup
        className="ia-provedores-grade"
        aria-labelledby={`${id}-pergunta`}
        value={provedor}
        onValueChange={escolher}
        disabled={chaveOcupada}
      >
        {cartoes.map((c) => {
          const idItem = `${id}-${c.id}`;
          return (
            <Label key={c.id} htmlFor={idItem} className="ia-provedor-cartao">
              <span className="ia-provedor-topo">
                <RadioGroupItem
                  id={idItem}
                  value={c.id}
                  aria-labelledby={`${idItem}-nome`}
                  aria-describedby={`${idItem}-desc`}
                />
                <span className="ia-provedor-nome" id={`${idItem}-nome`}>
                  {c.nome}
                </span>
              </span>
              <span className="ia-provedor-corpo" id={`${idItem}-desc`}>
                <span className="ia-provedor-modelo">
                  {c.modelo}
                  <span className="sr-only">. </span>
                </span>
                <span className={c.salva ? 'ia-provedor-chave ia-provedor-chave--salva' : 'ia-provedor-chave'}>
                  <span aria-hidden="true">{c.chave}</span>
                  <span className="sr-only">{c.chaveRotulo}</span>
                </span>
              </span>
            </Label>
          );
        })}
      </RadioGroup>
      {/* Sempre no DOM (muda só o texto), pra o leitor de tela anunciar a troca. */}
      <p className={aviso ? 'mudo ia-config-aviso' : 'sr-only'} role="status">
        {aviso}
      </p>

      {/* A parte da chave volta ao começo (campo vazio, sem mensagem) a cada troca de provedor. */}
      <ChaveIa
        key={provedor}
        provedor={provedor}
        status={status?.[provedor] ?? null}
        aoMudarStatus={(novo) => mudarStatusDe(provedor, novo)}
        aoSalvar={setStatus}
        aoOcupar={setChaveOcupada}
      />
    </>
  );
}

interface PropsChave {
  provedor: ProvedorIa;
  /** O status da chave deste provedor (null: ainda lendo). */
  status: StatusIa | null;
  aoMudarStatus: (novo: StatusIa) => void;
  /** O status de todos, que o `iaSalvarChave` devolve. */
  aoSalvar: (novo: StatusIaPorProvedor) => void;
  /**
   * v0.15.0: avisa se tem salvar, testar ou remover em andamento (trava a troca de provedor: o resultado
   * não se perde e o pedido seguinte não esbarra no "ocupado" do processo principal).
   */
  aoOcupar: (ocupado: boolean) => void;
}

function ChaveIa({ provedor, status, aoMudarStatus, aoSalvar, aoOcupar }: PropsChave) {
  const plataforma = usePlataforma();
  const id = useId();
  const info = PROVEDORES_IA[provedor];
  const [chave, setChave] = useState('');
  const [erroCampo, setErroCampo] = useState('');
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [ocupado, setOcupado] = useState<'salvar' | 'testar' | 'remover' | null>(null);
  const [copia, setCopia] = useState('');
  const vivo = useRef(true);
  const campoRef = useRef<HTMLInputElement>(null);
  const salvaRef = useRef<HTMLParagraphElement>(null);
  const testarRef = useRef<HTMLButtonElement>(null);
  const removerRef = useRef<HTMLButtonElement>(null);
  /**
   * Depois de salvar ou remover, o bloco troca: o foco vai pro texto da chave salva ou pro campo.
   * v0.14.0: o botão desabilitado enquanto ocupado perde o foco (vai pro <body>); quando nada mais está
   * ocupado, ele volta: pro "Testar chave" depois do teste, pro campo se o "Salvar" falhou, pro "Remover
   * chave" se a remoção falhou.
   */
  const focarDepois = useRef<'salva' | 'campo' | 'testar' | 'remover' | null>(null);

  useEffect(() => {
    if (ocupado !== null) return;
    const alvo = focarDepois.current;
    focarDepois.current = null;
    if (alvo === 'salva') salvaRef.current?.focus();
    else if (alvo === 'campo') campoRef.current?.focus();
    else if (alvo === 'testar') testarRef.current?.focus();
    else if (alvo === 'remover') removerRef.current?.focus();
  }, [status, ocupado]);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  useEffect(() => {
    aoOcupar(ocupado !== null);
  }, [ocupado, aoOcupar]);

  useEffect(() => () => aoOcupar(false), [aoOcupar]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setMensagem(null);
    const conferida = conferirChaveDigitada(provedor, chave);
    if (!conferida.ok) {
      setErroCampo(conferida.erro);
      campoRef.current?.focus();
      return;
    }
    setErroCampo('');
    setOcupado('salvar');
    try {
      const novo = await plataforma.iaSalvarChave?.(provedor, conferida.chave);
      if (!vivo.current) return;
      // A chave sai da tela assim que foi pro processo principal.
      setChave('');
      focarDepois.current = 'salva';
      if (novo) aoSalvar(novo);
      setMensagem({ erro: false, texto: 'Chave salva. Use "Testar chave" pra conferir se ela funciona.' });
    } catch (erro) {
      if (vivo.current) {
        focarDepois.current = 'campo';
        setErroCampo(mensagemDeErro(erro, 'Não deu pra salvar a chave. Tente de novo.'));
      }
    } finally {
      if (vivo.current) setOcupado(null);
    }
  }

  async function testar() {
    setMensagem(null);
    focarDepois.current = 'testar';
    setOcupado('testar');
    try {
      const fim = await plataforma.iaTestarChave?.(provedor);
      if (!vivo.current || !fim) return;
      setMensagem(fim.ok ? { erro: false, texto: 'A chave funcionou.' } : { erro: true, texto: fim.erro });
    } catch (erro) {
      if (vivo.current) setMensagem({ erro: true, texto: mensagemDeErro(erro, 'Não deu pra testar a chave. Tente de novo.') });
    } finally {
      if (vivo.current) setOcupado(null);
    }
  }

  async function remover() {
    setMensagem(null);
    setOcupado('remover');
    try {
      await plataforma.iaRemoverChave?.(provedor);
      if (!vivo.current) return;
      focarDepois.current = 'campo';
      aoMudarStatus(SEM_CHAVE);
      setMensagem({ erro: false, texto: 'Chave removida deste PC.' });
    } catch (erro) {
      if (vivo.current) {
        focarDepois.current = 'remover';
        setMensagem({ erro: true, texto: mensagemDeErro(erro, 'Não deu pra remover a chave. Tente de novo.') });
      }
    } finally {
      if (vivo.current) setOcupado(null);
    }
  }

  /** O endereço da chave vai pra área de transferência (o app não abre endereço fora das listas fixas). */
  function copiarEndereco() {
    setCopia('');
    const escrever = navigator.clipboard?.writeText(info.urlChave);
    if (!escrever) {
      setCopia('Não deu pra copiar: selecione o endereço e copie.');
      return;
    }
    escrever.then(
      () => {
        if (vivo.current) setCopia('Endereço copiado: cole no navegador.');
      },
      () => {
        if (vivo.current) setCopia('Não deu pra copiar: selecione o endereço e copie.');
      },
    );
  }

  const linhaMensagem = (
    <p role="status" className={mensagem?.erro ? 'ia-config-mensagem cor-erro' : 'ia-config-mensagem'}>
      {mensagem?.texto ?? ''}
    </p>
  );

  let parteDaChave;
  if (!status) {
    parteDaChave = (
      <p className="mudo" role="status">
        Lendo a chave…
      </p>
    );
  } else if (status.chaveSalva) {
    parteDaChave = (
      <>
        <p className="ia-config-salva" ref={salvaRef} tabIndex={-1}>
          <span aria-hidden="true">{textoChaveSalva(status)}</span>
          <span className="sr-only">{rotuloChaveSalva(status)}</span>
        </p>
        <div className="botoes">
          <Button ref={testarRef} type="button" variant="outline" disabled={ocupado !== null} onClick={() => void testar()}>
            {ocupado === 'testar' ? 'Testando…' : 'Testar chave'}
          </Button>
          <Button ref={removerRef} type="button" variant="outline" disabled={ocupado !== null} onClick={() => void remover()}>
            {ocupado === 'remover' ? 'Removendo…' : 'Remover chave'}
          </Button>
        </div>
        {linhaMensagem}
      </>
    );
  } else {
    parteDaChave = (
      <>
        <form className="ia-config-form" onSubmit={(e) => void salvar(e)} noValidate>
          <div className="campo ia-config-campo">
            <Label className="campo-rotulo" htmlFor={id}>
              {rotuloCampoChave(provedor)}
            </Label>
            <Input
              ref={campoRef}
              id={id}
              type="password"
              className="campo-input"
              value={chave}
              autoComplete="off"
              spellCheck={false}
              placeholder={info.exemploChave}
              aria-invalid={erroCampo ? true : undefined}
              aria-describedby={`${id}-dica${erroCampo ? ` ${id}-erro` : ''}`}
              onChange={(e) => {
                setChave(e.target.value);
                if (erroCampo) setErroCampo('');
              }}
            />
            <p className="campo-dica" id={`${id}-dica`}>
              {dicaCampoChave(provedor)}
            </p>
            {erroCampo ? (
              <p className="campo-erro" id={`${id}-erro`} role="alert">
                {erroCampo}
              </p>
            ) : null}
          </div>
          <div className="botoes">
            <Button type="submit" disabled={ocupado !== null}>
              {ocupado === 'salvar' ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>
        {linhaMensagem}
      </>
    );
  }

  return (
    <section className="ia-config-provedor" aria-labelledby={`${id}-titulo`}>
      <h3 className="ia-config-provedor-titulo" id={`${id}-titulo`}>
        {info.nome}
      </h3>
      <dl className="ia-config-ficha">
        <dt>Modelo</dt>
        <dd>{textoModelo(provedor)}</dd>
        <dt>Custo</dt>
        <dd>{info.custo}</dd>
        <dt>Onde criar a chave</dt>
        <dd>
          <span className="ia-config-onde">{info.ondeCriar}: </span>
          <span className="ia-config-url">{info.urlChave}</span>{' '}
          <Button
            type="button"
            variant="ghost"
            size="texto"
            className="ia-config-copiar"
            onClick={copiarEndereco}
          >
            Copiar endereço<span className="sr-only"> do {info.ondeCriar}</span>
          </Button>
          <span className={copia ? 'ia-config-copia' : 'sr-only'} role="status">
            {copia}
          </span>
        </dd>
      </dl>
      <div className="ia-config-textos">
        <p>{TEXTO_CHAVE_CIFRADA}</p>
        <p>{TEXTO_O_QUE_VAI_IA}</p>
      </div>
      {parteDaChave}
    </section>
  );
}
