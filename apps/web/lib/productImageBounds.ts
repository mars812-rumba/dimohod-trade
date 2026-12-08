export type ImageBounds = { x: number; y: number; width: number; height: number };

export function productImageBounds(image: { width: number; height: number; data: ArrayLike<number> }): ImageBounds | null {
  let left = image.width;
  let top = image.height;
  let right = -1;
  let bottom = -1;
  for (let vertical = 0; vertical < image.height; vertical++) {
    for (let horizontal = 0; horizontal < image.width; horizontal++) {
      const offset = (vertical * image.width + horizontal) * 4;
      if (image.data[offset + 3] < 48 || Math.min(image.data[offset], image.data[offset + 1], image.data[offset + 2]) > 245) continue;
      left = Math.min(left, horizontal);
      top = Math.min(top, vertical);
      right = Math.max(right, horizontal);
      bottom = Math.max(bottom, vertical);
    }
  }
  if (right < left || bottom < top) return null;
  const padding = Math.max(4, Math.ceil(Math.max(right - left + 1, bottom - top + 1) * 0.06));
  const startX = Math.max(0, left - padding);
  const startY = Math.max(0, top - padding);
  return { x: startX, y: startY, width: Math.min(image.width, right + padding + 1) - startX,
    height: Math.min(image.height, bottom + padding + 1) - startY };
}
