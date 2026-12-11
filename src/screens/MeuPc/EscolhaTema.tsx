import { useId, useRef } from 'react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { LogoAgua } from '../../components/LogoAgua';
import { Painel } from '../../components/Painel';
import { LogoTema } from '../../components/tema/LogoTema';
import { ehIdTema, ehTemaComArte, TEMAS } from '../../domain/temas';
import type { IdTema } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { trocarTema, useTema } from '../../tema';
import { ehCliqueRepetido, type Ponto } from '../../transicaoTema';
import './EscolhaTema.css';

/**
 * Bloco "Tema" da aba Configurações (v0.10.0; antes ficava no fim do Meu PC): um cartão por tema, com a miniatura (a logo do tema sobre as
 * cores dele), o nome e a cor de marca. Radio acessível (setas trocam). Troca na hora: o perfil
 * guarda e o App põe o tema em <html data-tema>. A miniatura leva `data-tema` do próprio tema, então
 * os tokens dela são os do tema do cartão, seja qual for o tema do app.
 * v0.11.0: a troca entra com a transição do tema escolhido (`trocarTema`). O círculo abre de onde o
 * ponteiro clicou no cartão; pelo teclado (as setas), do centro do cartão escolhido. O segundo clique
 * de um clique duplo não escolhe nada: o grupo o engole na captura. O tema do primeiro clique já mudou
 * o lugar dos cartões (o Mangá põe 150 px acima do painel) e o segundo cairia no cartão da linha
 * vizinha. O clique do teclado e o do `click()` (`detail` 0) passam.
 */
export function EscolhaTema() {
  const { atualizarPerfil } = usePerfil();
  const tema = useTema();
  const id = useId();
  // v0.11.0: onde o ponteiro desceu no grupo (a origem do círculo). Uma tecla apaga (a troca seguinte
  // veio do teclado) e a troca gasta: ponto velho não vale pra outra troca.
  const ponteiro = useRef<Ponto | null>(null);

  function escolher(valor: string) {
    if (!ehIdTema(valor)) return;
    const cartao = document.getElementById(`${id}-${valor}`)?.closest('.tema-cartao');
    const origem = { ponteiro: ponteiro.current, cartao: cartao?.getBoundingClientRect() ?? null };
    ponteiro.current = null;
    trocarTema(tema, valor, origem, () => atualizarPerfil((p) => ({ ...p, tema: valor })));
  }

  return (
    <Painel titulo="Tema">
      <p className="mudo temas-texto">O layout é o mesmo; muda a cor, a logo e os detalhes.</p>
      <RadioGroup
        className="temas-grade"
        aria-label="Tema"
        value={tema}
        onValueChange={escolher}
        onPointerDownCapture={(e) => {
          ponteiro.current = { x: e.clientX, y: e.clientY };
        }}
        onKeyDownCapture={() => {
          ponteiro.current = null;
        }}
        onClickCapture={(e) => {
          if (ehCliqueRepetido(e.detail)) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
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
