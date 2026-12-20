import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { mensagemDeErro } from '../../components/avisos/logicaAvisos';
import { Painel } from '../../components/Painel';
import { INTERVALO_VIGIA_MS, LIMITE_HOTSPOT_C, LIMITE_TEMP_GPU_C } from '../../domain/mcp/bateria';
import { usePerfil } from '../../perfil';
import { usePlataforma, type InfoMcp } from '../../platform/plataforma';

type Mensagem = { erro: boolean; texto: string } | null;

const TEXTO_SO_DESKTOP_MCP = 'Disponível no app de desktop.';
const TEXTO_SEM_SERVIDOR = 'O servidor do Benchmaxxing para o Claude Code não está na pasta do app. Baixe o Benchmaxxing de novo.';
/** v1.5.0: o que a chave "O Claude pode pedir testes" deixa (os limites saem das constantes do domínio). */
const TEXTO_TESTES_PELO_CLAUDE = `Ligada, o Claude pode pedir pra rodar o FurMark 2, e só ele: a cada pedido o app abre uma janela, e nada roda sem o seu clique em Rodar. Durante o teste, o app lê o log do HWiNFO a cada ${INTERVALO_VIGIA_MS / 1000} s e fecha o FurMark sozinho se a placa de vídeo chegar a ${LIMITE_TEMP_GPU_C} °C (ou o hotspot a ${LIMITE_HOTSPOT_C} °C), ou se o log parar. Sem o log do HWiNFO gravando, o teste não começa. CPU-Z e CrystalDiskMark continuam com você: o Claude só passa o passo a passo.`;
const TEXTO_REINSTALAR =
  'Já tinha a extensão da 1.4.0? Clique em Ligar ao Claude de novo pra instalar a versão nova (o Claude Desktop guarda uma cópia da extensão, e a da 1.4.0 não tem as ferramentas de pedir testes).';
const TEXTO_CHAVE_LIGADA = 'Chave ligada: o Claude pode pedir o FurMark 2, sempre com a sua confirmação aqui no app.';
const TEXTO_CHAVE_DESLIGADA = 'Chave desligada: o Claude não pede testes, só lê os dados. Desligar também cancela o teste que ele tiver pedido.';

const TEXTO_CAMINHO_TROCADO =
  'O caminho do app tem $, crase ou %, que o terminal pode trocar dentro das aspas duplas. No PowerShell (o terminal padrão do Windows), use este comando, com aspas simples:';

/**
 * v1.4.0: o cartão "Claude (MCP)" das Configurações, abaixo das dicas com IA, no mesmo estilo. O Claude
 * lê o resumo do PC, as rodadas, a comparação e as peças compatíveis pelo MCP local: sem chave de API e
 * só leitura. No desktop: "Ligar ao Claude" (abre a extensão .mcpb; o Claude Desktop mostra a janela de
 * instalação) e, pro Claude Code, o comando num campo de leitura com "Copiar". No navegador, só o aviso.
 * v1.5.0: a chave "O Claude pode pedir testes" (Switch do shadcn, desligada por padrão, guardada no perfil):
 * ligada, o Claude pode pedir o FurMark 2, com a confirmação no app a cada vez e a parada por temperatura.
 */
export function ClaudeMcpConfig() {
  const plataforma = usePlataforma();
  const temMcp = plataforma.infoMcp !== undefined && plataforma.abrirExtensaoClaude !== undefined;
  return (
    <Painel titulo="Claude (MCP)">
      <p className="mudo ia-config-texto">
        Com o Claude (Desktop ou Code), dá pra perguntar sobre o seu PC: ele lê o resumo do PC, as rodadas, a comparação
        entre elas e as peças compatíveis da base. Não precisa de chave de API. Por padrão é só leitura; com a chave de
        testes ligada, o Claude também pode pedir o FurMark 2, sempre com a sua confirmação no app.
      </p>
      {temMcp ? (
        <>
          <LigarClaude />
          <TestesPeloClaude />
        </>
      ) : (
        <p className="ia-config-nota">{TEXTO_SO_DESKTOP_MCP}</p>
      )}
    </Painel>
  );
}

function LigarClaude() {
  const plataforma = usePlataforma();
  const id = useId();
  const [info, setInfo] = useState<InfoMcp | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const vivo = useRef(true);
  const botaoRef = useRef<HTMLButtonElement>(null);
  /**
   * O botão desabilitado enquanto abre perde o foco (vai pro <body>), como nas dicas com IA: quando a
   * abertura termina, o foco volta pra ele.
   */
  const focarBotao = useRef(false);

  useEffect(() => {
    if (abrindo || !focarBotao.current) return;
    focarBotao.current = false;
    botaoRef.current?.focus();
  }, [abrindo]);

  useEffect(() => {
    vivo.current = true;
    plataforma.infoMcp?.().then(
      (i) => {
        if (vivo.current) setInfo(i);
      },
      () => {
        if (vivo.current) setInfo({ extensao: false, servidor: false, comando: null, comandoPowerShell: null });
      },
    );
    return () => {
      vivo.current = false;
    };
  }, [plataforma]);

  async function ligar() {
    setMensagem(null);
    focarBotao.current = document.activeElement === botaoRef.current;
    setAbrindo(true);
    try {
      const fim = await plataforma.abrirExtensaoClaude?.();
      if (!vivo.current || !fim) return;
      setMensagem(
        fim.ok
          ? { erro: false, texto: 'Abri a extensão: confirme a instalação na janela do Claude Desktop.' }
          : { erro: true, texto: fim.erro },
      );
    } catch (erro) {
      if (vivo.current) setMensagem({ erro: true, texto: mensagemDeErro(erro, 'Não deu pra abrir a extensão. Tente de novo.') });
    } finally {
      if (vivo.current) setAbrindo(false);
    }
  }

  return (
    <>
      <section className="mcp-config-parte" aria-labelledby={`${id}-desktop`}>
        <h3 className="ia-config-provedor-titulo" id={`${id}-desktop`}>
          No Claude Desktop
        </h3>
        <p className="mcp-config-texto">
          O botão abre a extensão do Benchmaxxing no Claude Desktop, que mostra a janela de instalação. Cada ferramenta
          pede a sua permissão no Claude na primeira vez.
        </p>
        <div className="botoes">
          <Button ref={botaoRef} type="button" disabled={abrindo} onClick={() => void ligar()}>
            {abrindo ? 'Abrindo…' : 'Ligar ao Claude'}
          </Button>
        </div>
        {/* Sempre no DOM (muda só o texto), pra o leitor de tela anunciar o resultado. */}
        <p role="status" className={mensagem?.erro ? 'ia-config-mensagem cor-erro' : 'ia-config-mensagem'}>
          {mensagem?.texto ?? ''}
        </p>
      </section>

      <section className="mcp-config-parte" aria-labelledby={`${id}-code`}>
        <h3 className="ia-config-provedor-titulo" id={`${id}-code`}>
          No Claude Code
        </h3>
        <p className="mcp-config-texto">Precisa do Node.js instalado no PC. Rode este comando no terminal:</p>
        {info === null ? (
          <p className="mudo" role="status">
            Procurando o servidor…
          </p>
        ) : info.comando ? (
          <>
            <CampoComando id={`${id}-comando`} rotulo="Comando do Claude Code" comando={info.comando} />
            {info.comandoPowerShell ? (
              <>
                <p className="mcp-config-texto mcp-config-aviso">{TEXTO_CAMINHO_TROCADO}</p>
                <CampoComando
                  id={`${id}-comando-ps`}
                  rotulo="Comando do Claude Code no PowerShell"
                  comando={info.comandoPowerShell}
                />
              </>
            ) : null}
          </>
        ) : (
          <p className="ia-config-nota">{TEXTO_SEM_SERVIDOR}</p>
        )}
      </section>
    </>
  );
}

/**
 * v1.5.0: a chave "O Claude pode pedir testes", no perfil (`claudePodePedirTestes`; sem o campo, desligada).
 * O foco fica na própria chave ao mudar, e o resultado é anunciado pela linha de status (sempre no DOM,
 * muda só o texto), como nas dicas com IA.
 */
function TestesPeloClaude() {
  const { perfil, atualizarPerfil } = usePerfil();
  const id = useId();
  const ligada = perfil.claudePodePedirTestes === true;
  const [aviso, setAviso] = useState('');

  function mudar(valor: boolean) {
    atualizarPerfil((p) => ({ ...p, claudePodePedirTestes: valor }));
    setAviso(valor ? TEXTO_CHAVE_LIGADA : TEXTO_CHAVE_DESLIGADA);
  }

  return (
    <section className="mcp-config-parte" aria-labelledby={`${id}-titulo`}>
      <h3 className="ia-config-provedor-titulo" id={`${id}-titulo`}>
        Testes pelo Claude
      </h3>
      <p className="mcp-config-texto" id={`${id}-texto`}>
        {TEXTO_TESTES_PELO_CLAUDE}
      </p>
      <p className="mcp-config-texto">{TEXTO_REINSTALAR}</p>
      <div className="mcp-config-chave">
        <Switch id={`${id}-chave`} checked={ligada} onCheckedChange={mudar} aria-describedby={`${id}-texto`} />
        <Label htmlFor={`${id}-chave`} className="mcp-config-chave-rotulo">
          O Claude pode pedir testes
        </Label>
      </div>
      {/* Sempre no DOM (muda só o texto), pra o leitor de tela anunciar a troca. */}
      <p role="status" className={aviso ? 'ia-config-mensagem' : 'sr-only'}>
        {aviso}
      </p>
    </section>
  );
}

/** O comando num campo de leitura com "Copiar": vai pra área de transferência; sem ela, fica selecionado no campo. */
function CampoComando({ id, rotulo, comando }: { id: string; rotulo: string; comando: string }) {
  const [copia, setCopia] = useState('');
  const vivo = useRef(true);
  const campoRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  function copiar() {
    setCopia('');
    const escrever = navigator.clipboard?.writeText(comando);
    const naMao = () => {
      campoRef.current?.select();
      if (vivo.current) setCopia('Não deu pra copiar: o comando ficou selecionado, copie com Ctrl+C.');
    };
    if (!escrever) {
      naMao();
      return;
    }
    escrever.then(() => {
      if (vivo.current) setCopia('Comando copiado: cole no terminal.');
    }, naMao);
  }

  return (
    <div className="campo mcp-config-campo">
      <Label className="campo-rotulo" htmlFor={id}>
        {rotulo}
      </Label>
      <div className="mcp-config-linha">
        <Textarea
          ref={campoRef}
          id={id}
          className="campo-input mcp-config-comando"
          value={comando}
          readOnly
          rows={1}
          spellCheck={false}
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button type="button" variant="outline" onClick={copiar}>
          Copiar<span className="sr-only"> o {rotulo.charAt(0).toLowerCase() + rotulo.slice(1)}</span>
        </Button>
      </div>
      <p className={copia ? 'ia-config-copia' : 'sr-only'} role="status">
        {copia}
      </p>
    </div>
  );
}
