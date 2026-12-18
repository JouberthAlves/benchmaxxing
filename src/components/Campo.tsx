import { useId, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { limparNumero, MAX_TEXTO, teclaNumeroBloqueada, textoColado } from './numeroDigitado';

interface Base {
  rotulo: ReactNode;
  dica?: ReactNode;
  erro?: string;
  /** O erro aparece enquanto a pessoa digita: role="alert", pro leitor de tela anunciar na hora. */
  erroAlerta?: boolean;
  /** Campo que falta preencher, sem texto de erro (a dica do botão já diz o quê): só o `aria-invalid`. */
  invalido?: boolean;
  className?: string;
}

function Moldura({
  id,
  rotulo,
  dica,
  erro,
  erroAlerta,
  className,
  children,
}: Base & { id: string; children: ReactNode }) {
  return (
    <div className={['campo', className].filter(Boolean).join(' ')}>
      <Label className="campo-rotulo" htmlFor={id} id={`${id}-rotulo`}>
        {rotulo}
      </Label>
      {children}
      {dica ? (
        <p className="campo-dica" id={`${id}-dica`}>
          {dica}
        </p>
      ) : null}
      {erro ? (
        <p className="campo-erro" id={`${id}-erro`} role={erroAlerta ? 'alert' : undefined}>
          {erro}
        </p>
      ) : null}
    </div>
  );
}

function invalidoAria(base: Base): true | undefined {
  return base.erro || base.invalido ? true : undefined;
}

function descritoPor(id: string, dica: unknown, erro: unknown): string | undefined {
  const ids = [dica ? `${id}-dica` : '', erro ? `${id}-erro` : ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

interface CampoNumeroProps extends Base {
  valor: string;
  aoMudar: (valor: string) => void;
  unidade?: string;
}

/**
 * Número: só dígitos e vírgula (bloqueia letra ao digitar, ao colar e no onChange), até 7 dígitos.
 * v0.13.0: o ponto sozinho é a vírgula decimal ("559.6", como os programas da bateria mostram).
 */
export function CampoNumero({ valor, aoMudar, unidade, ...base }: CampoNumeroProps) {
  const id = useId();

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    const alvo = e.currentTarget;
    const inicio = alvo.selectionStart ?? valor.length;
    const fim = alvo.selectionEnd ?? valor.length;
    // v0.13.0: confere o valor sem a seleção (o que a tecla substitui); ver teclaNumeroBloqueada.
    if (teclaNumeroBloqueada(e.key, valor.slice(0, inicio) + valor.slice(fim))) e.preventDefault();
  }

  function aoColar(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const alvo = e.currentTarget;
    // v0.13.0: também "559.6" e "1.234,5" (ver textoColado); o resto (letra, "12a,3,4") é ignorado.
    const colado = textoColado(e.clipboardData.getData('text'));
    if (colado === null) return;
    const inicio = alvo.selectionStart ?? valor.length;
    const fim = alvo.selectionEnd ?? valor.length;
    aoMudar(limparNumero(valor.slice(0, inicio) + colado + valor.slice(fim)));
  }

  return (
    <Moldura id={id} {...base}>
      <div className="campo-controle">
        <Input
          id={id}
          className="campo-input campo-input--numero"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={valor}
          onKeyDown={aoTeclar}
          onPaste={aoColar}
          onChange={(e) => aoMudar(limparNumero(e.target.value))}
          aria-invalid={invalidoAria(base)}
          aria-describedby={[unidade ? `${id}-unidade` : "", descritoPor(id, base.dica, base.erro) ?? ""].filter(Boolean).join(" ") || undefined}
        />
        {unidade ? <span className="campo-unidade" id={`${id}-unidade`}>{unidade}</span> : null}
      </div>
    </Moldura>
  );
}

interface CampoTextoProps extends Base {
  valor: string;
  aoMudar: (valor: string) => void;
  placeholder?: string;
  tipo?: 'text' | 'search';
  autoFocus?: boolean;
  /** Limite de caracteres (padrão: 60). */
  maxLength?: number;
  /** Obrigatório: `aria-required` (o texto do rótulo ou da dica diz por quê). */
  obrigatorio?: boolean;
  /** Id do campo (pra levar o foco até ele); sem ele, um id gerado. */
  idControle?: string;
}

export function CampoTexto({
  valor,
  aoMudar,
  placeholder,
  tipo = 'text',
  autoFocus,
  maxLength = MAX_TEXTO,
  obrigatorio,
  idControle,
  ...base
}: CampoTextoProps) {
  const idGerado = useId();
  const id = idControle ?? idGerado;
  return (
    <Moldura id={id} {...base}>
      <Input
        id={id}
        autoFocus={autoFocus}
        className="campo-input"
        type={tipo}
        maxLength={maxLength}
        autoComplete="off"
        value={valor}
        placeholder={placeholder}
        onChange={(e) => aoMudar(e.target.value.slice(0, maxLength))}
        aria-required={obrigatorio || undefined}
        aria-invalid={invalidoAria(base)}
        aria-describedby={descritoPor(id, base.dica, base.erro)}
      />
    </Moldura>
  );
}

/** O Radix não aceita `value=""` num item: quem precisa de "nenhuma" usa um valor sentinela. */
interface Opcao {
  valor: string;
  rotulo: string;
  /** v1.1.0: o grupo da opção (ex.: "AMD", "Intel"); opções seguidas do mesmo grupo ficam sob um título. */
  grupo?: string;
}

/** As opções em blocos seguidos do mesmo grupo (sem grupo, um bloco só, sem título). */
function emGrupos(opcoes: readonly Opcao[]): { grupo: string | undefined; opcoes: Opcao[] }[] {
  const blocos: { grupo: string | undefined; opcoes: Opcao[] }[] = [];
  for (const o of opcoes) {
    const ultimo = blocos.at(-1);
    if (ultimo && ultimo.grupo === o.grupo) ultimo.opcoes.push(o);
    else blocos.push({ grupo: o.grupo, opcoes: [o] });
  }
  return blocos;
}

interface CampoSelectProps extends Base {
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: readonly Opcao[];
  /** Texto do gatilho com `valor` vazio (nada escolhido ainda). */
  placeholder?: string;
  /** Id do gatilho (pra levar o foco até ele); sem ele, um id gerado. */
  idControle?: string;
}

export function CampoSelect({ valor, aoMudar, opcoes, placeholder, idControle, ...base }: CampoSelectProps) {
  const idGerado = useId();
  const id = idControle ?? idGerado;
  return (
    <Moldura id={id} {...base}>
      <Select value={valor} onValueChange={(v) => v && aoMudar(v)}>
        <SelectTrigger
          id={id}
          className="campo-input campo-select"
          aria-invalid={invalidoAria(base)}
          aria-describedby={descritoPor(id, base.dica, base.erro)}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent aria-labelledby={`${id}-rotulo`}>
          {emGrupos(opcoes).map((b, i) => {
            const itens = b.opcoes.map((o) => (
              <SelectItem key={o.valor} value={o.valor}>
                {o.rotulo}
              </SelectItem>
            ));
            return b.grupo ? (
              <SelectGroup key={`${b.grupo}-${i}`}>
                <SelectLabel>{b.grupo}</SelectLabel>
                {itens}
              </SelectGroup>
            ) : (
              itens
            );
          })}
        </SelectContent>
      </Select>
    </Moldura>
  );
}
