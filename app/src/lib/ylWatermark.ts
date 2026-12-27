// Marca d'água com o monograma "YL" oficial (app/public/yl-mark.png).
// O PNG é branco; recolorimo-lo para o navy da marca via máscara CSS (usa o canal
// alfa do PNG). IMPORTANTE: aplicar sempre numa camada PRÓPRIA (um overlay absoluto
// sem filhos) — a máscara também recortaria o conteúdo do elemento onde é aplicada.
const MARK = '/app/yl-mark.png';
const BRAND_NAVY = '30, 58, 138'; // #1e3a8a

/** Estilo de marca d'água YL (navy, tileada). `opacity` controla a subtileza; `tilePx` a densidade. */
export function ylWatermarkStyle(opacity = 0.05, tilePx = 150): React.CSSProperties {
  return {
    backgroundColor: `rgba(${BRAND_NAVY}, ${opacity})`,
    WebkitMaskImage: `url("${MARK}")`,
    maskImage: `url("${MARK}")`,
    WebkitMaskRepeat: 'repeat',
    maskRepeat: 'repeat',
    WebkitMaskSize: `${tilePx}px`,
    maskSize: `${tilePx}px`,
  };
}
