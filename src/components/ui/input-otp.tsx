import * as React from 'react';
import { OTPInput, OTPInputContext } from 'input-otp';
import { cn } from '@/lib/utils';

/*
 * InputOTP do shadcn (pacote input-otp), no visual do app. Na boas-vindas: 3 caixas separadas de
 * ~80 × 96 px, borda --line-controle, caixa ativa com borda --brand e cursor piscando só enquanto o
 * campo está em foco (o input-otp só marca isActive com foco). Sem separador: as caixas ficam lado a lado.
 * Movimento (index.css): a letra entra com scale 0,8 → 1 (120 ms); o cursor pisca 1 s com steps(1).
 */

function InputOTP({
  className,
  containerClassName,
  ...props
}: React.ComponentProps<typeof OTPInput> & {
  containerClassName?: string;
}) {
  return (
    <OTPInput
      data-slot="input-otp"
      containerClassName={cn('flex items-center has-disabled:opacity-50', containerClassName)}
      spellCheck={false}
      className={cn('disabled:cursor-not-allowed', className)}
      {...props}
    />
  );
}

function InputOTPGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="input-otp-group" className={cn('flex items-center gap-3', className)} {...props} />;
}

function InputOTPSlot({
  index,
  className,
  ...props
}: React.ComponentProps<'div'> & {
  index: number;
}) {
  const inputOTPContext = React.useContext(OTPInputContext);
  const { char, hasFakeCaret, isActive } = inputOTPContext?.slots[index] ?? {};

  return (
    <div
      data-slot="input-otp-slot"
      data-active={isActive}
      className={cn(
        'relative flex items-center justify-center rounded-md border border-input bg-card transition-[border-color] duration-120 ease-app data-[active=true]:border-2 data-[active=true]:border-ring aria-invalid:border-destructive',
        className,
      )}
      {...props}
    >
      {char ? (
        <span key={char} data-slot="input-otp-letra">
          {char}
        </span>
      ) : null}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div data-slot="input-otp-cursor" className="h-1/2 w-0.5 bg-ring" />
        </div>
      )}
    </div>
  );
}

export { InputOTP, InputOTPGroup, InputOTPSlot };
