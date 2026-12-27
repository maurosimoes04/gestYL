// Marca d'água com o monograma "YL" (navy, muito subtil, rodado) para fundos.
// Usada como background-image tileada; a cor é o navy da marca (#1e3a8a).
const tile = (opacity: number) =>
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><text x='22' y='108' transform='rotate(-8 90 90)' font-family='Georgia, "Times New Roman", serif' font-style='italic' font-weight='700' font-size='60' fill='#1e3a8a' fill-opacity='${opacity}'>YL</text></svg>`,
  );

/** Estilo de fundo com a marca YL tileada. `opacity` controla a subtileza (0.04 por omissão). */
export function ylWatermarkStyle(opacity = 0.04): React.CSSProperties {
  return {
    backgroundImage: `url("data:image/svg+xml,${tile(opacity)}")`,
    backgroundRepeat: 'repeat',
  };
}
