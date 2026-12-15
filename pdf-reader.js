import {
  createElement,
  Download,
  FileText,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
} from "lucide";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const glyph = (icon) => createElement(icon).outerHTML;
export function pdfTools(plan, kind, page = 1) {
  if (
    !plan?.pdf ||
    !/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(plan.pdf)
  )
    return "";
  const name = kind ? "dieta" : "allenamento";
  return `<div class="pdfTools">
    <button type="button" aria-haspopup="dialog" data-reader="${Number(page) || 1}">${glyph(FileText)} Vedi PDF ${name}</button>
    <a href="${plan.pdf}" download="${name}.pdf" aria-label="Scarica PDF ${name}" title="Scarica PDF ${name}">${glyph(Download)}</a>
  </div>`;
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-reader]");
  if (button)
    openReader(button.nextElementSibling, Number(button.dataset.reader));
});

async function openReader(link, initial) {
  const dialog = document.createElement("dialog");
  dialog.className = "pdfReader";
  dialog.setAttribute("aria-labelledby", "readerTitle");
  const tool = (id, label, icon) =>
    `<button id="${id}" type="button" aria-label="${label}" title="${label}">${glyph(icon)}</button>`;
  dialog.innerHTML = `<div class="readerBar">
    <b id="readerTitle">PDF ${link.download.split(".")[0]}</b>
    ${tool("closeReader", "Chiudi PDF", X)}</div>
    <div class="readerSheet" tabindex="0" aria-label="Documento"><span role="status">Apertura PDF…</span></div>
    <div class="readerBar">
    ${tool("prevPage", "Pagina precedente", ChevronLeft)}
    <span aria-live="polite" id="readerCount"></span>
    ${tool("nextPage", "Pagina successiva", ChevronRight)}
    ${tool("zoomOut", "Riduci zoom", ZoomOut)}
    ${tool("zoomIn", "Ingrandisci", ZoomIn)}</div>`;
  const find = (s) => dialog.querySelector(s);
  const sheet = find(".readerSheet");
  const close = find("#closeReader");
  close.before(link.cloneNode(true));
  document.body.append(dialog);
  let task,
    pdf,
    painting,
    generation = 0,
    zoom = 1,
    page = 1;
  const controls = [
    find("#prevPage"),
    find("#nextPage"),
    find("#zoomOut"),
    find("#zoomIn"),
  ];
  controls.forEach((b) => (b.disabled = true));
  function error() {
    sheet.textContent =
      "Impossibile visualizzare il PDF. Puoi scaricarlo con la freccia in alto.";
  }
  async function draw(reset = false) {
    if (!pdf || !dialog.open) return;
    const token = ++generation;
    painting?.cancel();
    find("#readerCount").textContent = page + " / " + pdf.numPages;
    [page === 1, page === pdf.numPages, zoom === 1, zoom === 4].forEach(
      (value, i) => (controls[i].disabled = value),
    );
    sheet.setAttribute("aria-busy", "true");
    try {
      const current = await pdf.getPage(page);
      if (token !== generation || !dialog.open) return;
      const base = current.getViewport({ scale: 1 });
      const width = sheet.clientWidth * zoom;
      const scale = Math.min(
        (width * Math.min(devicePixelRatio, 2)) / base.width,
        Math.sqrt(10000000 / (base.width * base.height)),
      );
      const viewport = current.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = width + "px";
      canvas.setAttribute(
        "aria-label",
        "Pagina " + page + " di " + pdf.numPages,
      );
      painting = current.render({ canvas, viewport });
      await painting.promise;
      if (token !== generation || !dialog.open) return;
      const old = sheet.querySelector("canvas");
      const factor = old ? width / old.offsetWidth : 1;
      const left = sheet.scrollLeft * factor,
        top = sheet.scrollTop * factor;
      sheet.replaceChildren(canvas);
      sheet.scrollTo(reset ? 0 : left, reset ? 0 : top);
    } catch (e) {
      if (
        token === generation &&
        dialog.open &&
        e.name !== "RenderingCancelledException"
      )
        error();
    } finally {
      if (token === generation) sheet.setAttribute("aria-busy", "false");
    }
  }
  controls.forEach(
    (b, i) =>
      (b.onclick = () => {
        if (i < 2) page += i === 0 ? -1 : 1;
        else zoom += i === 2 ? -0.5 : 0.5;
        draw(i < 2);
      }),
  );
  close.onclick = () => dialog.close();
  dialog.onkeydown = (e) => {
    if (e.key === "ArrowRight" && zoom === 1) controls[1].click();
    if (e.key === "ArrowLeft" && zoom === 1) controls[0].click();
  };
  const observer = new ResizeObserver(() => draw());
  dialog.onclose = () => {
    generation++;
    observer.disconnect();
    painting?.cancel();
    task?.destroy().catch(() => {});
    dialog.remove();
  };
  dialog.showModal();
  close.focus();
  try {
    const lib = await import("pdfjs-dist");
    if (!dialog.open) return;
    lib.GlobalWorkerOptions.workerSrc = worker;
    const bytes = Uint8Array.from(
      atob(link.getAttribute("href").split(",")[1]),
      (c) => c.charCodeAt(0),
    );
    task = lib.getDocument({ data: bytes, isEvalSupported: false });
    pdf = await task.promise;
    if (!dialog.open) return;
    page =
      Number.isInteger(initial) && initial > 0 && initial <= pdf.numPages
        ? initial
        : 1;
    observer.observe(sheet);
  } catch {
    if (dialog.open) error();
  }
}
