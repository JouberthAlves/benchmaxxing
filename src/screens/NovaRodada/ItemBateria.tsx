import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { lerNumero } from '../../domain/formato';
import type { EstadoTeste } from '../../domain/rodada';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { IconeChevronBaixo } from '@/components/ui/icones';
import { CampoNumero, CampoTexto } from '../../components/Campo';
import { erroDoNumero } from '../../components/numeroDigitado';
import { COMO_PEGAR } from '../../tutoriais/passos';
import { ComoPegarCorpo } from '../../tutoriais/Tutorial';
import type { CampoBench, ItemBateria } from './bateria';
import { correcoes, valoresParaEditar } from './numerosLidos';
import { resumoDoItem, type EtiquetaItem } from './vez';

/**
 * Estado de um teste da bateria na Nova rodada. v0.8.0: o que veio do arquivo (`importados`, e a
 * série e os trechos do HWiNFO), os avisos da leitura e o erro, quando o arquivo não deu pra ler.
 */
export interface EstadoItem extends EstadoTeste {
  avisos?: string[];
  erro?: string;
  /** HWiNFO: hora da 1ª linha do log (o início da rodada pro aviso do FurMark). */
  inicioLog?: string;
  /** FurMark 2: data e hora do teste lido (o aviso de teste antigo é montado na hora de mostrar). */
  dataTeste?: string;
  /** HWiNFO (Parte 2): os trechos foram conferidos e confirmados à mão. */
  trechosConfirmados?: boolean;
}

interface Props {
  item: ItemBateria;
  estado: EstadoItem;
  /** v0.9.1: "agora" (o da vez), "feito", "próximo", "em andamento" (HWiNFO gravando) ou "pendente". */
  etiqueta: EtiquetaItem;
  /** Navegador: os números são lidos, mas o original não fica guardado. */
  arquivoDeExemplo: boolean;
  /** Lendo o arquivo solto agora. */
  lendo: boolean;
  /** "Versão do programa" (opcional, v0.7.0). */
  versao: string;
  aoMudarVersao: (versao: string) => void;
  aoArquivo: (arquivo: File) => void;
  /** Digitado do zero, ou a correção dos números importados ("Editar números"). */
  aoDigitar: (valores: Record<string, string>) => void;
  /** v0.8.0: a pasta do log escolhida na Preparar (pros caminhos do "Como pegar o arquivo"). */
  pastaLog?: string;
  /**
   * v0.8.0: botões a mais ao lado da área de soltar (HWiNFO: "Marcar início da bateria"; FurMark 2,
   * v0.9.1: "Rodar pelo app"). Só no item pendente (o da vez e os outros).
   */
  acoesExtras?: ReactNode;
  /** v0.8.0: embaixo do item feito (HWiNFO: a conferência dos trechos). */
  depoisDosLidos?: ReactNode;
  /** v0.8.0: o campo da versão com outro nome (CPU-Z: a versão do benchmark) e a dica dele. */
  rotuloVersao?: string;
  placeholderVersao?: string;
  dicaVersao?: string;
}

/** Avisos da leitura e o erro, embaixo do item ou do jogo. */
export function MensagensLeitura({ avisos, erro }: { avisos?: readonly string[]; erro?: string }) {
  return (
    <>
      {erro ? (
        <p className="campo-erro bench-erro" role="alert">
          {erro}
        </p>
      ) : null}
      {avisos && avisos.length > 0 ? (
        <ul className="bench-avisos">
          {avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** Exemplo do campo "Versão do programa" no formato que cada programa mostra (versões deste PC em 2026-11-26). */
const EXEMPLO_VERSAO: Partial<Record<ItemBateria['id'], string>> = {
  hwinfo: '8.60',
  furmark2: '2.11.0.4',
  crystaldiskmark: '9.0.3',
};

const CLASSE_ETIQUETA: Record<EtiquetaItem, string> = {
  agora: 'etiqueta--vez',
  feito: 'etiqueta--ok',
  próximo: 'etiqueta--mudo',
  'em andamento': 'etiqueta--mudo',
  pendente: 'etiqueta--mudo',
};

/**
 * Um teste da bateria (v0.9.1, opção B, "só o próximo aberto"):
 * - o da vez: borda --brand, etiqueta "agora", a área de soltar e o "Como pegar…" aberto (passos e print);
 * - o feito: uma linha (nome, "feito", o resumo do que foi lido, "Editar números" e "Trocar arquivo"),
 *   com os avisos embaixo;
 * - o pendente fora da vez: nome, descrição curta, etiqueta, a área de soltar e "Ver como ›", que abre
 *   o mesmo bloco do da vez.
 * O bloco abre sozinho quando o item vira o da vez e fecha quando a vez passa adiante, a menos que
 * a pessoa o tenha aberto à mão (aí fica aberto até ela fechar).
 */
export function ItemBateriaView({
  item,
  estado,
  etiqueta,
  arquivoDeExemplo,
  lendo,
  versao,
  aoMudarVersao,
  aoArquivo,
  aoDigitar,
  pastaLog,
  acoesExtras,
  depoisDosLidos,
  rotuloVersao = 'Versão do programa',
  placeholderVersao = `Ex.: ${EXEMPLO_VERSAO[item.id] ?? '1.0'}`,
  dicaVersao = 'Opcional. Ajuda a comparar rodadas feitas com versões diferentes.',
}: Props) {
  const idForm = useId();
  const entradaArquivo = useRef<HTMLInputElement>(null);
  const [formAberto, setFormAberto] = useState(false);
  const daVez = etiqueta === 'agora';
  const feito = etiqueta === 'feito';
  const [comoAberto, setComoAberto] = useState(daVez);
  // Aberto (ou fechado) à mão: aí a vez passar adiante não mexe no bloco. O que abriu sozinho por ser
  // o da vez fecha quando a vez passa (ex.: HWiNFO "em andamento" depois de "Marcar início").
  const [aMao, setAMao] = useState(false);
  const [daVezAntes, setDaVezAntes] = useState(daVez);
  if (daVez !== daVezAntes) {
    setDaVezAntes(daVez);
    if (daVez) setComoAberto(true);
    else if (!aMao) setComoAberto(false);
  }
  function abrirOuFecharAMao(aberto: boolean) {
    setComoAberto(aberto);
    setAMao(aberto);
  }
  const tutorial = COMO_PEGAR[item.id];
  const importado = estado.estado === 'importado';
  const editado = importado && Object.keys(estado.valores ?? {}).length > 0;
  const chaves = item.campos.map((c) => c.chave);
  // "Editar números" de um importado: obrigatório só o que veio do arquivo (o HWiNFO sem o trecho do
  // FurMark 2 não tem a temperatura da GPU, e ninguém precisa inventar uma pra corrigir a da CPU).
  const exigidos = importado ? chaves.filter((c) => estado.importados?.[c] !== undefined) : undefined;
  const resumo = feito ? resumoDoItem(item.id, estado) : '';

  const nome = (
    // tabIndex -1: recebe o foco quando o cartão dos arquivos achados fecha.
    <h3 className="bench-nome" tabIndex={-1}>
      {item.nome}
    </h3>
  );
  const rotuloEtiqueta = (
    <span className={`etiqueta ${CLASSE_ETIQUETA[etiqueta]}`}>
      <span className="sr-only">Estado: </span>
      {lendo ? 'lendo…' : etiqueta}
    </span>
  );

  // "Digitar resultado"/"Editar números": a versão do programa (v0.9.1: mora aqui, já que o item feito
  // é uma linha só) e o formulário dos números.
  const formulario = formAberto ? (
    <div className="bench-editar" id={idForm}>
      <CampoTexto
        className="bench-versao"
        rotulo={rotuloVersao}
        valor={versao}
        aoMudar={aoMudarVersao}
        maxLength={40}
        placeholder={placeholderVersao}
        dica={dicaVersao}
      />
      <FormularioBench
        id={`${idForm}-numeros`}
        nome={item.nome}
        campos={item.campos}
        exigidos={exigidos}
        iniciais={importado ? valoresParaEditar(chaves, estado.importados, estado.valores) : estado.valores}
        aoSalvar={(v) => {
          aoDigitar(importado ? (correcoes(v, estado.importados) ?? {}) : v);
          setFormAberto(false);
        }}
        aoCancelar={() => setFormAberto(false)}
      />
    </div>
  ) : null;

  if (feito) {
    return (
      <li className="bench bench--feito" data-estado={estado.estado}>
        <div className="bench-linha">
          {nome}
          {rotuloEtiqueta}
          {resumo ? (
            <span className="bench-resumo num">
              {resumo}
              {editado ? <span className="bench-resumo-editado"> (editado)</span> : null}
            </span>
          ) : null}
          <span className="bench-links">
            <Button
              type="button"
              variant="ghost"
              size="texto"
              className="bench-link"
              aria-expanded={formAberto}
              aria-controls={formAberto ? idForm : undefined}
              onClick={() => setFormAberto((a) => !a)}
            >
              Editar números<span className="sr-only"> do {item.nome}</span>
            </Button>
            {item.importa ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="texto"
                  className="bench-link"
                  disabled={lendo}
                  onClick={() => entradaArquivo.current?.click()}
                >
                  Trocar arquivo<span className="sr-only"> do {item.nome}</span>
                </Button>
                <input
                  ref={entradaArquivo}
                  type="file"
                  accept={item.importa.aceita}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const [arquivo] = e.target.files ?? [];
                    if (arquivo) aoArquivo(arquivo);
                    e.target.value = '';
                  }}
                />
              </>
            ) : null}
          </span>
        </div>
        {formulario}
        <MensagensLeitura avisos={importado ? estado.avisos : undefined} erro={estado.erro} />
        {importado && arquivoDeExemplo ? (
          <p className="mudo bench-nota-arquivo">No navegador os números são lidos, mas o arquivo original não fica guardado.</p>
        ) : null}
        {depoisDosLidos}
      </li>
    );
  }

  const acoes = (
    <div className="bench-acoes">
      {item.importa ? (
        <ZonaSoltar rotulo={item.importa.rotulo} aceita={item.importa.aceita} aoArquivos={([a]) => a && aoArquivo(a)} />
      ) : daVez ? (
        <p className="bench-sem-importar">{item.comoDigitar}</p>
      ) : null}
      <Button
        type="button"
        variant="outline"
        aria-expanded={formAberto}
        aria-controls={formAberto ? idForm : undefined}
        onClick={() => setFormAberto((a) => !a)}
      >
        Digitar resultado
      </Button>
      {acoesExtras}
    </div>
  );

  return (
    <Collapsible asChild open={comoAberto} onOpenChange={abrirOuFecharAMao}>
      <li
        className={daVez ? 'bench bench--vez' : 'bench bench--pendente'}
        data-estado={estado.estado}
      >
        {daVez ? (
          <div className="bench-topo">
            <div className="bench-linha">
              {nome}
              {rotuloEtiqueta}
            </div>
            <p className="bench-mede">{item.mede}</p>
          </div>
        ) : (
          <div className="bench-linha">
            {nome}
            <span className="bench-curta">{item.curta}</span>
            {rotuloEtiqueta}
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" size="texto" className="bench-link bench-ver-como">
                Ver como<span className="sr-only"> pegar o resultado do {item.nome}</span>
                <IconeChevronBaixo className="bench-ver-como-seta" />
              </Button>
            </CollapsibleTrigger>
          </div>
        )}
        {acoes}
        {formulario}
        <MensagensLeitura erro={estado.erro} />
        {daVez ? (
          <div className="como">
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="como-gatilho">
                <IconeChevronBaixo className="como-chevron" />
                {tutorial.titulo}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="como-conteudo">
              <ComoPegarCorpo programa={item.id} pastaLog={pastaLog} />
            </CollapsibleContent>
          </div>
        ) : (
          <CollapsibleContent className="como como-conteudo">
            <ComoPegarCorpo programa={item.id} pastaLog={pastaLog} />
          </CollapsibleContent>
        )}
      </li>
    </Collapsible>
  );
}

/** Área de soltar arquivo (bateria e jogos acompanhados). `multiplos`: aceita mais de um de uma vez. */
export function ZonaSoltar({
  rotulo,
  aceita,
  aoArquivos,
  multiplos = false,
  texto = 'Solte o arquivo aqui ou clique pra escolher',
}: {
  rotulo: string;
  aceita: string;
  aoArquivos: (arquivos: File[]) => void;
  multiplos?: boolean;
  texto?: string;
}) {
  const id = useId();
  const [sobre, setSobre] = useState(false);

  function receber(lista: FileList | null | undefined) {
    const arquivos = [...(lista ?? [])];
    if (arquivos.length > 0) aoArquivos(multiplos ? arquivos : arquivos.slice(0, 1));
  }

  return (
    <label
      htmlFor={id}
      className={sobre ? 'soltar soltar--sobre' : 'soltar'}
      onDragOver={(e) => {
        e.preventDefault();
        setSobre(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        receber(e.dataTransfer.files);
      }}
    >
      <span>{texto}</span>
      <span className="soltar-formato">{rotulo}</span>
      <input
        id={id}
        type="file"
        accept={aceita}
        multiple={multiplos}
        className="sr-only"
        onChange={(e) => {
          receber(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );
}

/**
 * Formulário de "Digitar resultado": números com a validação de CampoNumero. `conferir` (jogos)
 * olha os valores enquanto a pessoa digita e, se achar problema, avisa e não deixa salvar.
 * `exigidos`: as chaves que precisam de número (sem ele, todas); as outras podem ficar vazias.
 */
export function FormularioBench({
  id,
  nome,
  campos,
  iniciais,
  aoSalvar,
  aoCancelar,
  conferir,
  exigidos,
}: {
  id: string;
  nome: string;
  campos: readonly CampoBench[];
  exigidos?: readonly string[];
  iniciais?: Record<string, string>;
  aoSalvar: (valores: Record<string, string>) => void;
  aoCancelar: () => void;
  conferir?: (valores: Record<string, number | null>) => string | undefined;
}) {
  const [valores, setValores] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {};
    for (const c of campos) v[c.chave] = iniciais?.[c.chave] ?? '';
    return v;
  });
  const [tentou, setTentou] = useState(false);
  // v0.13.0: a cada envio recusado, o foco vai pro primeiro campo com erro.
  const formRef = useRef<HTMLFormElement>(null);
  const [envios, setEnvios] = useState(0);
  useEffect(() => {
    if (envios > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [envios]);
  const numeros: Record<string, number | null> = {};
  for (const c of campos) numeros[c.chave] = lerNumero(valores[c.chave] ?? '');
  const exigido = (c: CampoBench) => exigidos === undefined || exigidos.includes(c.chave);
  // Falta: o exigido sem número, e o opcional com um texto que não é número.
  const faltando = campos.filter(
    (c) => numeros[c.chave] === null && (exigido(c) || (valores[c.chave] ?? '').trim() !== ''),
  );
  const problema = conferir?.(numeros);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTentou(true);
    if (faltando.length === 0 && !problema) aoSalvar(valores);
    else setEnvios((n) => n + 1);
  }

  function mudar(chave: string, valor: string) {
    setValores((v) => ({ ...v, [chave]: valor }));
  }

  return (
    <form ref={formRef} id={id} className="bench-form" onSubmit={enviar} noValidate aria-label={`Resultado do ${nome}`}>
      <div className="bench-form-campos">
        {campos.map((c) => (
          <CampoNumero
            key={c.chave}
            rotulo={
              c.dica ? (
                <>
                  <span title={`${c.rotulo}: ${c.dica}`}>{c.rotulo}</span>
                  <span className="sr-only">: {c.dica}</span>
                </>
              ) : (
                c.rotulo
              )
            }
            unidade={c.unidade}
            valor={valores[c.chave] ?? ''}
            aoMudar={(v) => mudar(c.chave, v)}
            // v0.13.0: a mesma regra do "Faltam N campos" (a "," sozinha também marca o campo).
            erro={tentou ? erroDoNumero(valores[c.chave] ?? '', exigido(c)) : undefined}
          />
        ))}
      </div>
      {problema ? (
        <p className="campo-erro" role="alert">
          {problema}
        </p>
      ) : null}
      {tentou && faltando.length > 0 ? (
        <p className="campo-erro" role="alert">
          {faltando.length === 1 ? 'Falta 1 campo' : `Faltam ${faltando.length} campos`} para salvar.
        </p>
      ) : null}
      <div className="botoes">
        <Button type="submit">Salvar resultado</Button>
        <Button type="button" variant="outline" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
