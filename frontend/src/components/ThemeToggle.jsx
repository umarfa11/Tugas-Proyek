import React from 'react';
import { Sun, Moon, Smartphone, ChevronDown } from 'lucide-react';
import useThemeStore from '../store/themeStore';

const ThemeToggle = ({ variant = 'segmented', className = '' }) => {
  const { theme, setTheme } = useThemeStore();

  const options = [
    { id: 'light', label: 'Terang', icon: Sun },
    { id: 'dark', label: 'Gelap', icon: Moon },
    { id: 'system', label: 'Sesuai Device', icon: Smartphone },
  ];

  const activeOption = options.find((opt) => opt.id === theme) || options[2];
  const ActiveIcon = activeOption.icon;
  const isCompact = variant === 'compact';

  return (
    <div className={`relative ${isCompact ? 'inline-block' : 'w-full'} ${className}`}>
      <ActiveIcon
        size={15}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-primary z-10"
      />
      <select
        value={theme}
        onChange={(e) => setTheme(e.target.value)}
        aria-label="Pilih Tema Aplikasi"
        className={`appearance-none bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-dark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all cursor-pointer pl-8 sm:pl-9 pr-7 sm:pr-8 ${
          isCompact ? 'h-9 sm:h-10 max-w-[140px] sm:max-w-none' : 'w-full py-2.5'
        }`}
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400"
      />
    </div>
  );
};

export default ThemeToggle;
