// comum.js — arranque comum a todas as páginas com cabeçalho:
// cabeçalho e rodapé (layout), sessão no header (auth), fundo preto ou branco (tema) e
// pré-carregamento das páginas seguintes.
// Cada entrada de página chama arrancarPagina() depois de ter o seu <main> no DOM.

import { montarLayout } from '../ui/layout.js';
import { iniciarAuth } from '../core/auth.js';
import { iniciarTema } from '../ui/tema.js';
import { iniciarPreCarregamento } from '../ui/pre-carregar.js';

export function arrancarPagina() {
  montarLayout();
  iniciarAuth().catch((e) => console.error('[auth]', e));
  iniciarTema();
  iniciarPreCarregamento();
}
