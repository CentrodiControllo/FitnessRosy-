// Only the cropped square leaves this editor. Re-encoding removes EXIF metadata.
export function showPortrait(value) {
  const valid = typeof value === "string" && value.length < 80000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value);
  document.body.classList.toggle("customPortrait", valid);
  if (valid) document.body.style.setProperty("--portrait", 'url("' + value + '")');
  else document.body.style.removeProperty("--portrait");
}

export function editPortrait(current, online) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.id = "portraitEditor";
    dialog.setAttribute("aria-labelledby","portraitTitle");
    dialog.innerHTML = `<h2 id="portraitTitle">Immagine della testata</h2>
      <small>${online ? "Il ritaglio sarà sincronizzato con l’archivio Firebase." : "Il ritaglio resterà in questo browser."} La foto originale resta sul dispositivo.</small>
      <label>Scegli una foto<input type="file" accept="image/jpeg,image/png,image/webp,image/avif"></label>
      <p role="status"></p>
      <div hidden>
        <canvas width="480" height="480" aria-label="Anteprima del ritaglio"></canvas>
        <label>Zoom<input type="range" min="100" max="300" value="100"></label>
        <label>Posizione orizzontale<input type="range" value="50"></label>
        <label>Posizione verticale<input type="range" value="50"></label>
      </div>
      <footer><button>Annulla</button><button class="primary" disabled>Salva foto</button></footer>`;
    document.body.append(dialog);
    const [file, zoom, x, y] = dialog.querySelectorAll("input");
    const [cancel, save] = dialog.querySelectorAll("button");
    const canvas = dialog.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    const status = dialog.querySelector("p");
    let photo, result = current;
    function draw() {
      const w = photo.naturalWidth, h = photo.naturalHeight;
      const side = Math.min(w,h)*100/zoom.value;
      x.disabled = w === side;
      y.disabled = h === side;
      ctx.fillStyle = "#000";
      ctx.fillRect(0,0,480,480);
      ctx.drawImage(photo,(w-side)*x.value/100,(h-side)*y.value/100,side,side,0,0,480,480);
    }
    for (const slider of [zoom,x,y]) slider.oninput = draw;
    file.onchange = async () => {
      const image = file.files[0];
      if (!image) return;
      save.disabled = true;
      canvas.parentElement.hidden = true;
      status.textContent = "Preparazione anteprima…";
      file.disabled = true;
      const url = URL.createObjectURL(image);
      try {
        if (!/^image\/(jpeg|png|webp|avif)$/.test(image.type)) throw Error();
        photo = new Image();
        photo.src = url;
        await photo.decode();
        zoom.value = 100;
        x.value = y.value = 50;
        draw();
        status.textContent = "";
        canvas.parentElement.hidden = false;
        save.disabled = false;
      } catch {
        status.textContent = "Foto illeggibile. Prova con un file JPG o PNG.";
      } finally {
        URL.revokeObjectURL(url);
        file.disabled = false;
      }
    };
    save.onclick = () => {
      for (const quality of [.84,.72,.56,.4,.25,.15]) {
        const value = canvas.toDataURL("image/jpeg",quality);
        if (value.length < 80000) {
          result = value;
          dialog.close();
          return;
        }
      }
      status.textContent = "Immagine troppo grande. Prova un altro ritaglio.";
    };
    cancel.onclick = () => dialog.close();
    dialog.onclose = () => { dialog.remove(); resolve(result); };
    dialog.showModal();
  });
}
