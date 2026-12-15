import React, { useEffect, useState } from "react";
import { apiFetch } from "./api";

type Props = { imageKey: string; alt?: string; className?: string };

export function PrivateImage({ imageKey, alt = "", className = "" }: Props) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setSrc(null);
    apiFetch("/app-api/files/" + encodeURIComponent(imageKey))
      .then(async (response) => {
        if (!response.ok) throw new Error("No se pudo cargar la imagen");
        return response.blob();
      })
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => setSrc(null));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageKey]);

  if (!src) return <div aria-hidden="true" className={className + " bg-inset"} />;
  return <img src={src} alt={alt} loading="lazy" className={className} />;
}
