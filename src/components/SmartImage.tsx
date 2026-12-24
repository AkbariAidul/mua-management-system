import type { ImgHTMLAttributes } from "react";
import { stockSrcSet } from "@/lib/utils";

/**
 * Image with responsive srcset for local stock WebPs.
 * Stock photos are illustrative placeholders (Pexels) until replaced with real documentation.
 */
export function SmartImage({
  src,
  alt,
  className,
  sizes,
  priority,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { src: string; alt: string; priority?: boolean }) {
  const srcSet = stockSrcSet(src);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      src={src}
      alt={alt}
      srcSet={srcSet || undefined}
      sizes={srcSet ? sizes ?? "(max-width: 768px) 100vw, 50vw" : undefined}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      className={className}
    />
  );
}
