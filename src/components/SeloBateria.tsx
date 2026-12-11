import { NOME_BATERIA } from '../domain/perfil';
import type { TipoBateria } from '../domain/tipos';
import './SeloBateria.css';

/**
 * v0.12.0: o selo "bateria Blender" (artboard "Leitura"): na Nota de uma rodada Blender e no Ranking
 * com o placar Blender. No estilo do selo EXEMPLO, com a borda e o texto na cor da marca do tema.
 */
export function SeloBateria({ bateria, className }: { bateria: TipoBateria; className?: string }) {
  return (
    <span className={['selo', 'selo-bateria', className].filter(Boolean).join(' ')}>bateria {NOME_BATERIA[bateria]}</span>
  );
}
