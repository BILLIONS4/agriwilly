// Compression des photos sur le téléphone avant enregistrement (données mobiles chères, stockage limité)
export function compresserPhoto(fichier: File, largeurMax = 640, qualite = 0.55): Promise<string> {
  return new Promise((ok, ko) => {
    const lecteur = new FileReader();
    lecteur.onerror = () => ko(lecteur.error);
    lecteur.onload = () => {
      const img = new Image();
      img.onerror = () => ko(new Error("Image illisible"));
      img.onload = () => {
        const k = Math.min(1, largeurMax / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL("image/jpeg", qualite));
      };
      img.src = lecteur.result as string;
    };
    lecteur.readAsDataURL(fichier);
  });
}

export function position(): Promise<string | undefined> {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(undefined);
    navigator.geolocation.getCurrentPosition((p) => ok(`${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)}`), () => ok(undefined), { timeout: 4000, maximumAge: 600000 });
  });
}
