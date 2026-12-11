/**
 * Base Blender do app (v0.12.0): o `src/data/base/blender.json`, gerado do snapshot CC0 do Open Data
 * por `npm run base:blender` (`scripts/gerar-base-blender.mjs`), conferido na carga com o
 * `validarBaseBlender`, como o `base.ts` faz com a base de peças. Só o renderer importa daqui (o
 * processo principal do Electron não carrega a base).
 */
import dados from '../../data/base/blender.json';
import { validarBaseBlender } from './baseBlender';
import type { BaseBlender } from './tipos';

const lido = validarBaseBlender(dados);
if (!lido.ok) {
  throw new Error(`src/data/base/blender.json não tem a forma da base Blender (rode \`npm run base:blender\`): ${lido.erro}`);
}

/** A base Blender do app (data do snapshot em `BASE_BLENDER.versao`). */
export const BASE_BLENDER: BaseBlender = lido.base;
