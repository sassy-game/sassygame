import { S_PATH } from "@/components/brand/logo";

/** The flame S as a playing-card pip, in the current text colour. */
export function Pip({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size * (104 / 140)} height={size} viewBox="0 0 104 140" aria-hidden="true" focusable="false">
      <path fill="currentColor" d={S_PATH} />
    </svg>
  );
}
