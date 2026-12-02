import { Snowflake, Sun } from 'lucide-react';
import { useTheme } from '@/lib/vx-theme';

/** Warm / cool switch. Shown in every app's header. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useTheme();
  const warm = theme === 'warm';
  return (
    <button
      type="button"
      onClick={() => setTheme(warm ? 'cool' : 'warm')}
      aria-label={warm ? 'Switch to cool colors' : 'Switch to warm colors'}
      title={warm ? 'Cool colors' : 'Warm colors'}
      className={`vx-theme-toggle ${className}`}
    >
      <span className="vx-theme-knob" data-warm={warm}>
        {warm ? <Sun className="h-3.5 w-3.5" /> : <Snowflake className="h-3.5 w-3.5" />}
      </span>
      <span className="font-mono text-[10px] uppercase tracking-[0.2em]">{warm ? 'Warm' : 'Cool'}</span>
    </button>
  );
}
