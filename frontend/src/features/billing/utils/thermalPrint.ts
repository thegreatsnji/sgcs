import { useEffect } from "react";

const PX_PER_MM = 96 / 25.4;
/** Folga para o papel não cortar a última linha nem criar uma segunda página. */
const EXTRA_FEED_MM = 4;

/**
 * Impressora térmica (rolo): ao imprimir um recibo térmico, a página passa a ter a largura do
 * papel e a altura do próprio recibo — evita avançar papel em branco até ao tamanho A4.
 */
export function useThermalReceiptPrint() {
  useEffect(() => {
    let pageStyle: HTMLStyleElement | null = null;

    const onBeforePrint = () => {
      const receipt = document.querySelector<HTMLElement>(".receipt-thermal[data-paper-mm]");
      if (!receipt) return;
      const widthMm = Number(receipt.dataset.paperMm);
      const heightMm = Math.ceil(receipt.getBoundingClientRect().height / PX_PER_MM) + EXTRA_FEED_MM;
      pageStyle = document.createElement("style");
      pageStyle.textContent = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;
      document.head.appendChild(pageStyle);
      document.body.classList.add("print-thermal");
    };

    const onAfterPrint = () => {
      pageStyle?.remove();
      pageStyle = null;
      document.body.classList.remove("print-thermal");
    };

    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
      onAfterPrint();
    };
  }, []);
}
