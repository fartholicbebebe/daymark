import React from 'react';
import { BookOpen, Monitor, Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../types';

interface ThemeSwitcherProps {
  mode: ThemeMode;
  onChange: (mode: ThemeMode) => void;
  compact?: boolean;
}

const MODES: Array<{ id: ThemeMode; label: string; short: string; Icon: React.FC<{ size?: number }> }> = [
  { id: 'light', label: 'Светлая тема', short: 'Свет', Icon: Sun },
  { id: 'paper', label: 'Тёплая бумага', short: 'Бумага', Icon: BookOpen },
  { id: 'dark', label: 'Тёмная тема', short: 'Тёмн', Icon: Moon },
  { id: 'system', label: 'Как в системе', short: 'Авто', Icon: Monitor },
];

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ mode, onChange, compact = false }) => {
  return (
    <div className={`segmented ${compact ? 'theme-segmented' : ''}`} role="radiogroup" aria-label="Выбор темы">
      {MODES.map(({ id, label, short, Icon }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={mode === id}
          title={label}
          className={`segmented-item ${mode === id ? 'active' : ''}`}
          onClick={() => onChange(id)}
        >
          <Icon size={13} />
          {!compact && <span>{short}</span>}
        </button>
      ))}
    </div>
  );
};
