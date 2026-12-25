import { ReactNode, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  dotClass?: string;
  textClass?: string;
  icon?: ReactNode;
};

type CustomSelectProps<T extends string> = {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  placement?: 'up' | 'down';
  triggerClassName?: string;
};

export default function CustomSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled = false,
  placement = 'down',
  triggerClassName = '',
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [menuStyle, setMenuStyle] = useState<{ top?: number; bottom?: number; left: number; minWidth: number }>({
    left: 0,
    minWidth: 140,
  });

  const selected = options.find(opt => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (placement === 'up') {
        setMenuStyle({
          bottom: window.innerHeight - rect.top + 6,
          left: rect.left,
          minWidth: Math.max(rect.width, 168),
        });
      } else {
        setMenuStyle({
          top: rect.bottom + 6,
          left: Math.min(rect.left, window.innerWidth - Math.max(rect.width, 148) - 12),
          minWidth: Math.max(rect.width, 140),
        });
      }
    };

    updatePosition();

    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, placement]);

  return (
    <div className="custom-select" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`custom-select-trigger ${open ? 'open' : ''} ${triggerClassName}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen(prev => !prev)}
      >
        {selected?.dotClass && <span className={`custom-select-dot ${selected.dotClass}`} />}
        {selected?.icon}
        <span className={`custom-select-value ${selected?.textClass || ''}`}>{selected?.label}</span>
        <ChevronDown size={13} className="custom-select-chevron" />
      </button>

      {open && (
        <div
          className="custom-select-menu"
          role="listbox"
          aria-label={ariaLabel}
          style={menuStyle}
        >
          {options.map(option => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`custom-select-option ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  setOpen(false);
                  if (option.value !== value) {
                    onChange(option.value);
                  }
                }}
              >
                {option.dotClass && <span className={`custom-select-dot ${option.dotClass}`} />}
                {option.icon}
                <span className={option.textClass || ''}>{option.label}</span>
                {isSelected && <Check size={13} className="custom-select-check" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
