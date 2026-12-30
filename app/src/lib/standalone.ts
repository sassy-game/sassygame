/** How the page knows it runs as the installed app (browser code only; `navigator.standalone` is Safari's own, older sign). */
export const STANDALONE = "(display-mode: standalone)";

export const isStandalone = () => window.matchMedia(STANDALONE).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
