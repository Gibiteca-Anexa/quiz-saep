// Ícones desenhados (consultoria 2, 22/12): entram no lugar dos emojis, que cada sistema desenha de um jeito.
// Mesmo traço dos ícones que o app já tinha (relógio, engrenagem, pódio) e seguem a cor do texto (currentColor).
const linha = d => `<svg class="ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICONES = {
  celular: linha('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  webcam: linha('<circle cx="12" cy="9.5" r="6.5"/><circle cx="12" cy="9.5" r="2.2"/><path d="M8 20.5h8M12 16v4.5"/>'),
  // Insígnias (arte provisória: a definitiva vem da direção de arte)
  medalhinha: linha('<path d="M8 2.5l4 7 4-7"/><circle cx="12" cy="15.5" r="6" fill="currentColor" fill-opacity=".25"/><path d="M12 13v5M10.7 14l1.3-1"/>'),
  fogo5: linha('<path d="M12 2.5c.6 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.2-3.8 2.2-5 .3 1.5 1 2.3 1.8 2.5C10.3 8 10.6 5 12 2.5z" fill="currentColor" fill-opacity=".25"/>'),
  fogo10: linha('<path d="M12 2.5c.6 3.6 5.5 5.6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.2-3.8 2.2-5 .3 1.5 1 2.3 1.8 2.5C10.3 8 10.6 5 12 2.5z" fill="currentColor" fill-opacity=".6"/>'),
  clube100k: linha('<path d="M4 9l3-5h10l3 5-8 11z" fill="currentColor" fill-opacity=".25"/><path d="M4 9h16M9.5 9l2.5 11 2.5-11"/>'),
  precisao: linha('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>'),
  ascendente: linha('<path d="M12 3l2.6 5.7 6.2.7-4.6 4.2 1.3 6.1L12 16.6l-5.5 3.1 1.3-6.1L3.2 9.4l6.2-.7z" fill="currentColor" fill-opacity=".25"/>'),
};
export const icone = nome => ICONES[nome] || '';
