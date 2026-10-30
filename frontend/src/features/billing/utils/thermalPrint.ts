import { useEffect } from "react";

/**
 * Impressora térmica (rolo, ex.: POS-80): usar o papel do próprio driver, sem margens.
 * Um @page com tamanho próprio faz o Chrome encolher o recibo e centrá-lo no papel longo
 * do driver (80 × 3276 mm), gastando papel em branco antes do recibo. Com `size: auto`
 * o recibo começa no topo e o driver pára depois da última linha impressa.
 */
export function useThermalReceiptPrint() {
  useEffect(() => {
    let pageStyle: HTMLStyleElement | null = null;

    const onBeforePrint = () => {
      if (!document.querySelector(".receipt-thermal")) return;
      pageStyle = document.createElement("style");
      pageStyle.textContent = "@page { size: auto; margin: 0; }";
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
