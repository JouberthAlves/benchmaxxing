import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { LogoAgua } from '../../components/LogoAgua';
import { Painel } from '../../components/Painel';
import { LogoTema } from '../../components/tema/LogoTema';
import { ehIdTema, ehTemaComArte, TEMAS } from '../../domain/temas';
import type { IdTema } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { useTema } from '../../tema';
import './EscolhaTema.css';

/**
 * Bloco "Tema" da aba Configurações (v0.10.0; antes ficava no fim do Meu PC): um cartão por tema, com a miniatura (a logo do tema sobre as
 * cores dele), o nome e a cor de marca. Radio acessível (setas trocam). Troca na hora: o perfil
 * guarda e o App põe o tema em <html data-tema>. A miniatura leva `data-tema` do próprio tema, então
 * os tokens dela são os do tema do cartão, seja qual for o tema do app.
 */
export function EscolhaTema() {
  const { atualizarPerfil } = usePerfil();
  const tema = useTema();
  const id = useId();

  function escolher(valor: string) {
    if (!ehIdTema(valor)) return;
    atualizarPerfil((p) => ({ ...p, tema: valor }));
  }

  return (
    <Painel titulo="Tema">
      <p className="mudo temas-texto">O layout é o mesmo; muda a cor, a logo e os detalhes.</p>
      <RadioGroup className="temas-grade" aria-label="Tema" value={tema} onValueChange={escolher}>
        {TEMAS.map((t) => (
          <Label key={t.id} className="tema-cartao" htmlFor={`${id}-${t.id}`}>
            <MiniaturaTema tema={t.id} />
            <span className="tema-cartao-pe">
              <RadioGroupItem id={`${id}-${t.id}`} value={t.id} />
              <span className="tema-cartao-nome">{t.nome}</span>
              <span className="tema-cartao-cor" data-tema={t.id} aria-hidden="true" />
            </span>
          </Label>
        ))}
      </RadioGroup>
    </Painel>
  );
}

/** A logo do tema parada, sobre o fundo e um painel do tema (só enfeite: o nome está no rótulo). */
function MiniaturaTema({ tema }: { tema: IdTema }) {
  return (
    <span className="tema-mini" data-tema={tema} aria-hidden="true">
      <span className="tema-mini-logo">
        {ehTemaComArte(tema) ? <LogoTema tema={tema} tamanho="mini" animar={false} /> : <LogoAgua tamanho="barra" animar={false} />}
      </span>
      <span className="tema-mini-painel">
        <span className="tema-mini-barra" />
        <span className="tema-mini-linha" />
      </span>
    </span>
  );
}
