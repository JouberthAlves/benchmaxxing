import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensagemDeErro } from '../../components/avisos/logicaAvisos';
import { Painel } from '../../components/Painel';
import { usePlataforma, type StatusIa } from '../../platform/plataforma';
import {
  conferirChaveDigitada,
  rotuloChaveSalva,
  TEXTO_CUSTO_IA,
  TEXTO_O_QUE_VAI_IA,
  TEXTO_SO_DESKTOP_IA,
  textoChaveSalva,
} from './chaveIa';

type Mensagem = { erro: boolean; texto: string } | null;

/**
 * v0.14.0 (Parte 2): o bloco "Dicas com IA (opcional)" das Configurações. No desktop: colar a chave da
 * API da Anthropic (campo de senha) e "Salvar"; depois, "Chave salva, termina em ••••abcd", "Testar chave"
 * e "Remover chave", com o texto do custo e do que vai. A chave vai pro processo principal e nunca volta.
 * No navegador, só o aviso de que é no app de desktop.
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
      {temIa ? <ChaveIa /> : <p className="ia-config-nota">{TEXTO_SO_DESKTOP_IA}</p>}
    </Painel>
  );
}

function ChaveIa() {
  const plataforma = usePlataforma();
  const id = useId();
  const [status, setStatus] = useState<StatusIa | null>(null);
  const [chave, setChave] = useState('');
  const [erroCampo, setErroCampo] = useState('');
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [ocupado, setOcupado] = useState<'salvar' | 'testar' | 'remover' | null>(null);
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
    plataforma.iaStatus?.().then(
      (s) => {
        if (vivo.current) setStatus(s);
      },
      () => {
        if (vivo.current) setStatus({ chaveSalva: false, final: null });
      },
    );
    return () => {
      vivo.current = false;
    };
  }, [plataforma]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setMensagem(null);
    const conferida = conferirChaveDigitada(chave);
    if (!conferida.ok) {
      setErroCampo(conferida.erro);
      campoRef.current?.focus();
      return;
    }
    setErroCampo('');
    setOcupado('salvar');
    try {
      const novo = await plataforma.iaSalvarChave?.(conferida.chave);
      if (!vivo.current) return;
      // A chave sai da tela assim que foi pro processo principal.
      setChave('');
      focarDepois.current = 'salva';
      if (novo) setStatus(novo);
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
      const fim = await plataforma.iaTestarChave?.();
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
      await plataforma.iaRemoverChave?.();
      if (!vivo.current) return;
      focarDepois.current = 'campo';
      setStatus({ chaveSalva: false, final: null });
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

  const textos = (
    <div className="ia-config-textos">
      <p>{TEXTO_CUSTO_IA}</p>
      <p>{TEXTO_O_QUE_VAI_IA}</p>
    </div>
  );

  const linhaMensagem = (
    <p role="status" className={mensagem?.erro ? 'ia-config-mensagem cor-erro' : 'ia-config-mensagem'}>
      {mensagem?.texto ?? ''}
    </p>
  );

  if (!status) {
    return (
      <>
        {textos}
        <p className="mudo" role="status">
          Lendo a chave…
        </p>
      </>
    );
  }

  if (status.chaveSalva) {
    return (
      <>
        {textos}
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
  }

  return (
    <>
      {textos}
      <form className="ia-config-form" onSubmit={(e) => void salvar(e)} noValidate>
        <div className="campo ia-config-campo">
          <Label className="campo-rotulo" htmlFor={id}>
            Chave da API da Anthropic
          </Label>
          <Input
            ref={campoRef}
            id={id}
            type="password"
            className="campo-input"
            value={chave}
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            aria-invalid={erroCampo ? true : undefined}
            aria-describedby={`${id}-dica${erroCampo ? ` ${id}-erro` : ''}`}
            onChange={(e) => {
              setChave(e.target.value);
              if (erroCampo) setErroCampo('');
            }}
          />
          <p className="campo-dica" id={`${id}-dica`}>
            Crie a chave no console da Anthropic e cole aqui.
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
