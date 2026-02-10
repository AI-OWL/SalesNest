'use client';

import { CheckCircle2 } from 'lucide-react';

interface BlockCardHeaderProps {
  icon: React.ReactNode;
  iconBg: string;
  iconBorder: string;
  title: string;
  subtitle?: string;
  isCompleted: boolean;
  darkMode?: boolean;
  /** Optional accent color for visual emphasis */
  accentColor?: string;
}

const textPrimary = (dark: boolean) => (dark ? '#e2d6ff' : '#1e1b3a');
const textMuted = (dark: boolean) => (dark ? '#6b5fad' : '#8b7aa8');

export function BlockCardHeader({
  icon,
  iconBg,
  iconBorder,
  title,
  subtitle,
  isCompleted,
  darkMode = false,
  accentColor,
}: BlockCardHeaderProps) {
  return (
    <div className="relative">
      {/* Optional accent stripe at top */}
      {accentColor && (
        <div 
          className="absolute -top-8 -left-8 -right-8 h-1 rounded-t-2xl"
          style={{
            background: `linear-gradient(90deg, ${accentColor}, ${accentColor}80, ${accentColor})`,
            opacity: 0.6,
          }}
        />
      )}
      
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0 flex-1">
          {/* Enhanced icon with multiple shadow layers */}
          <div className="relative shrink-0">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 hover:scale-105"
              style={{
                background: iconBg,
                border: `2px solid ${iconBorder}`,
                boxShadow: accentColor
                  ? `0 0 0 3px ${accentColor}15, 0 4px 12px ${accentColor}20, 0 1px 2px rgba(0,0,0,0.1)`
                  : darkMode
                  ? '0 4px 12px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.05)'
                  : '0 4px 12px rgba(124,58,237,0.08), 0 1px 3px rgba(0,0,0,0.06)',
              }}
            >
              {icon}
            </div>
            
            {/* Enhanced completion indicator */}
            {isCompleted && (
              <div
                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full flex items-center justify-center shadow-lg animate-in fade-in zoom-in duration-300"
                style={{
                  background: darkMode 
                    ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)' 
                    : 'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
                  border: `2.5px solid ${darkMode ? '#0a0820' : '#ffffff'}`,
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.4)',
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-white" strokeWidth={3} />
              </div>
            )}
          </div>

          <div className="min-w-0 pt-1">
            <h2
              className="text-2xl font-extrabold tracking-tight leading-tight mb-1"
              style={{ 
                color: textPrimary(darkMode), 
                letterSpacing: '-0.025em',
                textShadow: darkMode ? '0 1px 2px rgba(0,0,0,0.2)' : 'none',
              }}
            >
              {title}
            </h2>
            {subtitle && (
              <p 
                className="text-sm font-semibold tabular-nums flex items-center gap-2" 
                style={{ color: textMuted(darkMode) }}
              >
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {isCompleted && (
          <span
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide shadow-sm"
            style={{
              background: darkMode 
                ? 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(34,197,94,0.1))' 
                : 'linear-gradient(135deg, #ecfdf5, #d1fae5)',
              color: darkMode ? '#6ee7b7' : '#059669',
              border: `1.5px solid ${darkMode ? 'rgba(34,197,94,0.25)' : '#a7f3d0'}`,
              boxShadow: darkMode 
                ? '0 2px 8px rgba(34,197,94,0.1)' 
                : '0 2px 8px rgba(16,185,129,0.1)',
            }}
          >
            <CheckCircle2 className="w-3 h-3" strokeWidth={3} />
            Done
          </span>
        )}
      </div>
    </div>
  );
}