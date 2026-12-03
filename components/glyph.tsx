import { GLYPHS, type GlyphName } from '@/lib/glyphs';

/** An icon from Beetle Glyphs, drawn in the current text colour. */
export function Glyph({ name, size = 18, className }: { name: GlyphName; size?: number; className?: string }) {
  return (
    <svg
      className={`glyph${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: GLYPHS[name] }}
    />
  );
}
