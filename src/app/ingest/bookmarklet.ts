/**
 * Runs on the chapter page, so it is stringified: keep it self-contained.
 * Opens the tool and hands over the chapter once the tool says it is ready.
 */
function capture(tool: string) {
  const body = document.querySelector(".twi-article, .entry-content, main article");
  if (!body) return alert("PlotArmor: no chapter text found on this page.");
  const title =
    document.querySelector<HTMLElement>(".entry-title, article h1")?.innerText ??
    document.title.replace(/\s+[-–|]\s+The Wandering Inn\s*$/i, "");
  const clone = body.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll("script,style,nav,hr,.sharedaddy,.jp-relatedposts,.wp-block-buttons,.metadata,.tts-paragraph-player")
    .forEach((n) => n.remove());
  clone.querySelectorAll("p,a").forEach((n) => {
    if (/^\s*(previous|next) chapter\s*$/i.test(n.textContent ?? "")) n.remove();
  });
  // innerText needs layout to keep paragraph breaks, so attach it off-screen.
  clone.style.cssText = "position:absolute;left:-99999px";
  document.body.appendChild(clone);
  const text = clone.innerText.replace(/\n{3,}/g, "\n\n").trim();
  clone.remove();
  const win = window.open(`${tool}/ingest`, "_blank");
  if (!win) return alert("PlotArmor: allow pop-ups for this site, then click again.");
  addEventListener("message", function send(e) {
    if (e.source !== win || e.origin !== tool || e.data !== "plotarmor-ready") return;
    win.postMessage({ plotarmor: 1, title: title.trim(), url: location.href, text }, tool);
    removeEventListener("message", send);
  });
}

/** `javascript:` URL that captures a chapter and opens the tool at `origin`. */
export function bookmarkletUrl(origin: string): string {
  return `javascript:${encodeURIComponent(`(${capture.toString()})(${JSON.stringify(origin)})`)}`;
}
