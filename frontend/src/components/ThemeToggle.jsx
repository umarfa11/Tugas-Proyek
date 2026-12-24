import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Smartphone, ChevronDown } from 'lucide-react';
import useThemeStore from '../store/themeStore';

const ThemeToggle = ({ variant = 'compact', className = '' }) => {
  const { theme, setTheme } = useThemeStore();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const options = [
    { id: 'light', label: 'Terang', icon: Sun },
    { id: 'dark', label: 'Gelap', icon: Moon },
    { id: 'system', label: 'Sesuai Device', icon: Smartphone },
  ];

  const activeOption = options.find((opt) => opt.id === theme) || options[2];
  const ActiveIcon = activeOption.icon;
  const openUpward = variant === 'segmented';

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Tema: ${activeOption.label}`}
        title={`Tema: ${activeOption.label}`}
        className="h-9 sm:h-10 px-2.5 bg-gray-50 dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 rounded-xl flex items-center justify-center gap-1.5 text-dark dark:text-slate-100 transition-all cursor-pointer shadow-2xs"
      >
        <ActiveIcon size={16} className="text-primary shrink-0" />
        <ChevronDown
          size={13}
          className={`text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute ${
            openUpward ? 'bottom-full mb-1.5 left-0' : 'top-full mt-1.5 right-0'
          } p-1.5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl shadow-xl z-50 flex flex-col gap-1 min-w-[44px] animate-fade-in`}
        >
          {options.map((opt) => {
            const Icon = opt.icon;
            const isActive = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTheme(opt.id);
                  setIsOpen(false);
                }}
                title={opt.label}
                aria-label={opt.label}
                className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                  isActive
                    ? 'bg-primary/15 text-primary'
                    : 'text-gray-500 dark:text-slate-400 hover:bg-gray-100 dark:hover:bg-slate-800 hover:text-dark dark:hover:text-white'
                }`}
              >
                <Icon size={16} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ThemeToggle;
