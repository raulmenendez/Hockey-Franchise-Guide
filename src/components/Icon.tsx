import type { LucideIcon, LucideProps } from 'lucide-react';
import { forwardRef } from 'react';

/** Line icon sized to the text around it (same set and stroke as the mobile bottom bar). */
export function Ic({ as: Icon, className = '', ...rest }: { as: LucideIcon; className?: string } & LucideProps) {
  return <Icon className={`ic ${className}`} strokeWidth={2} aria-hidden {...rest} />;
}

/** Hockey puck in the same line style (the icon set has none). */
export const Puck = forwardRef<SVGSVGElement, LucideProps>(function Puck({ size = 24, strokeWidth = 2, color = 'currentColor', ...rest }, ref) {
  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
      <ellipse cx="12" cy="8.5" rx="10" ry="4.5" />
      <path d="M2 8.5v7c0 2.5 4.5 4.5 10 4.5s10-2 10-4.5v-7" />
    </svg>
  );
}) as unknown as LucideIcon;
