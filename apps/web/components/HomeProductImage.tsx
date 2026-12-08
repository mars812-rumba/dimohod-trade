"use client";

import Image from "next/image";
import { useState } from "react";
import type { MediaItem } from "@/lib/api";
import { productImageBounds, type ImageBounds } from "@/lib/productImageBounds";
import styles from "./HomeProductShowcase.module.css";

export function HomeProductImage({ image, base }: { image: MediaItem; base: string }) {
  const [frame, setFrame] = useState<(ImageBounds & { originalSource: string; source: string; naturalWidth: number; naturalHeight: number }) | null>(null);
  const source = image.url.startsWith("/") ? `${base}${image.url}` : image.url;
  const activeFrame = frame?.originalSource === source ? frame : null;
  return <>
    <Image src={source} alt="" width={image.width ?? 800} height={image.height ?? 1200}
      className={activeFrame ? styles.measuredImage : undefined}
      sizes="(max-width: 600px) 75vw, (max-width: 1050px) 140px, 180px"
      unoptimized={!image.url.startsWith("/") || /\.webp(?:\?|$)/i.test(image.url)}
      onLoad={event => {
        const element = event.currentTarget;
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 256 / Math.max(element.naturalWidth, element.naturalHeight));
        canvas.width = Math.max(1, Math.round(element.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(element.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) return;
        try {
          context.drawImage(element, 0, 0, canvas.width, canvas.height);
          const bounds = productImageBounds(context.getImageData(0, 0, canvas.width, canvas.height));
          if (bounds) setFrame({ ...bounds, originalSource: source, source: element.currentSrc || element.src, naturalWidth: canvas.width, naturalHeight: canvas.height });
        } catch {
          setFrame(null);
        }
      }} />
    {activeFrame ? <svg className={styles.framedImage} viewBox={`${activeFrame.x} ${activeFrame.y} ${activeFrame.width} ${activeFrame.height}`} aria-hidden="true" focusable="false">
      <image href={activeFrame.source} width={activeFrame.naturalWidth} height={activeFrame.naturalHeight} />
    </svg> : null}
  </>;
}
