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

/** Photo de profil : recadrée au centre en carré, réduite à 256 px, JPEG (environ 15 à 25 Ko) */
export function photoProfil(fichier: File, cote = 256, qualite = 0.82): Promise<string> {
  return new Promise((ok, ko) => {
    if (!fichier.type.startsWith("image/")) return ko(new Error("Ce fichier n'est pas une image"));
    const lecteur = new FileReader();
    lecteur.onerror = () => ko(lecteur.error);
    lecteur.onload = () => {
      const img = new Image();
      img.onerror = () => ko(new Error("Image illisible"));
      img.onload = () => {
        const c = Math.min(img.width, img.height);
        const t = Math.min(cote, c);
        const k = document.createElement("canvas");
        k.width = t; k.height = t;
        const g = k.getContext("2d")!;
        g.imageSmoothingQuality = "high";
        g.drawImage(img, (img.width - c) / 2, (img.height - c) / 2, c, c, 0, 0, t, t);
        ok(k.toDataURL("image/jpeg", qualite));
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
