import { useId, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { contarDigitos, limparNumero, MAX_DIGITOS, MAX_TEXTO } from './numeroDigitado';

interface Base {
  rotulo: ReactNode;
  dica?: ReactNode;
  erro?: string;
  /** O erro aparece enquanto a pessoa digita: role="alert", pro leitor de tela anunciar na hora. */
  erroAlerta?: boolean;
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

function descritoPor(id: string, dica: unknown, erro: unknown): string | undefined {
  const ids = [dica ? `${id}-dica` : '', erro ? `${id}-erro` : ''].filter(Boolean);
  return ids.length ? ids.join(' ') : undefined;
}

interface CampoNumeroProps extends Base {
  valor: string;
  aoMudar: (valor: string) => void;
  unidade?: string;
}

/** Número: só dígitos e vírgula (bloqueia letra ao digitar, ao colar e no onChange), até 7 dígitos. */
export function CampoNumero({ valor, aoMudar, unidade, ...base }: CampoNumeroProps) {
  const id = useId();

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    const alvo = e.currentTarget;
    const temSelecao = alvo.selectionStart !== alvo.selectionEnd;
    if (e.key === ',') {
      if (valor.includes(',') && !temSelecao) e.preventDefault();
      return;
    }
    if (e.key < '0' || e.key > '9') {
      e.preventDefault();
      return;
    }
    if (!temSelecao && contarDigitos(valor) >= MAX_DIGITOS) e.preventDefault();
  }

  function aoColar(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const alvo = e.currentTarget;
    const colado = e.clipboardData.getData('text').trim();
    // Só aceita a colagem se o texto inteiro já for um número válido (dígitos e no máximo uma
    // vírgula); senão "12a,3,4" viraria um número inventado.
    if (!/^\d*,?\d*$/.test(colado)) return;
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
          aria-invalid={base.erro ? true : undefined}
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
}

export function CampoTexto({
  valor,
  aoMudar,
  placeholder,
  tipo = 'text',
  autoFocus,
  maxLength = MAX_TEXTO,
  ...base
}: CampoTextoProps) {
  const id = useId();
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
        aria-invalid={base.erro ? true : undefined}
        aria-describedby={descritoPor(id, base.dica, base.erro)}
      />
    </Moldura>
  );
}

/** O Radix não aceita `value=""` num item: quem precisa de "nenhuma" usa um valor sentinela. */
interface Opcao {
  valor: string;
  rotulo: string;
}

interface CampoSelectProps extends Base {
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: readonly Opcao[];
}

export function CampoSelect({ valor, aoMudar, opcoes, ...base }: CampoSelectProps) {
  const id = useId();
  return (
    <Moldura id={id} {...base}>
      <Select value={valor} onValueChange={(v) => v && aoMudar(v)}>
        <SelectTrigger
          id={id}
          className="campo-input campo-select"
          aria-invalid={base.erro ? true : undefined}
          aria-describedby={descritoPor(id, base.dica, base.erro)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent aria-labelledby={`${id}-rotulo`}>
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Moldura>
  );
}
