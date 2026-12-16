import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEventHandler,
  type Ref,
} from 'react';

interface CalendarPickerProps {
  id: string;
  label: string;
  value: string;
  min?: string;
  max?: string;
  invalid?: boolean;
  onChange: (value: string) => void;
  buttonRef?: Ref<HTMLButtonElement>;
  onBlur?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement>;
}

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function toIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function displayDate(value: string): string {
  const date = parseIso(value);
  return date
    ? `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`
    : 'Selecione a data';
}

export function CalendarPicker({
  id,
  label,
  value,
  min,
  max,
  invalid = false,
  onChange,
  buttonRef,
  onBlur,
  onKeyDown,
}: CalendarPickerProps) {
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const parsed = parseIso(value);
    return parsed
      ? new Date(parsed.getFullYear(), parsed.getMonth(), 1)
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = parseIso(value);
  const minValue = min || '';
  const maxValue = max || '';

  useEffect(() => {
    const parsed = parseIso(value);
    if (parsed) setVisibleMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const days = useMemo(() => {
    const firstWeekday =
      (new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay() + 6) %
      7;
    const dayCount = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + 1,
      0
    ).getDate();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: dayCount }, (_, index) => index + 1),
    ];
  }, [visibleMonth]);

  const moveMonth = (amount: number) => {
    setVisibleMonth(
      (current) => new Date(current.getFullYear(), current.getMonth() + amount, 1)
    );
  };

  return (
    <div className="arames-calendar-picker" ref={rootRef}>
      <button
        ref={buttonRef}
        aria-label={`${label}: ${displayDate(value)}. Abrir calendário`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-invalid={invalid || undefined}
        className={`arames-calendar-trigger${invalid ? ' is-invalid' : ''}`}
        id={id}
        type="button"
        onBlur={onBlur}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={onKeyDown}
      >
        <span>{displayDate(value)}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="arames-calendar-icon">
          <path d="M7 2v4m10-4v4M4 9h16M5 4h14a1 1 0 0 1 1 1v15H4V5a1 1 0 0 1 1-1Z" />
        </svg>
      </button>
      {open && (
        <div
          aria-label={`Calendário: ${label}`}
          className="arames-calendar-popover"
          role="dialog"
        >
          <div className="arames-calendar-header">
            <button
              aria-label="Mês anterior"
              className="arames-calendar-nav"
              type="button"
              onClick={() => moveMonth(-1)}
            >
              ‹
            </button>
            <strong aria-live="polite">
              {MONTHS[visibleMonth.getMonth()]} {visibleMonth.getFullYear()}
            </strong>
            <button
              aria-label="Próximo mês"
              className="arames-calendar-nav"
              type="button"
              onClick={() => moveMonth(1)}
            >
              ›
            </button>
          </div>
          <div className="arames-calendar-grid" role="grid">
            {WEEKDAYS.map((day) => (
              <span className="arames-calendar-weekday" key={day}>
                {day}
              </span>
            ))}
            {days.map((day, index) => {
              if (day == null)
                return (
                  <span
                    aria-hidden="true"
                    className="arames-calendar-empty"
                    key={`blank-${index}`}
                  />
                );
              const date = new Date(
                visibleMonth.getFullYear(),
                visibleMonth.getMonth(),
                day
              );
              const iso = toIso(date);
              const disabled =
                (minValue && iso < minValue) || (maxValue && iso > maxValue);
              const today = iso === toIso(new Date());
              return (
                <button
                  aria-label={`${day} ${MONTHS[visibleMonth.getMonth()]} ${visibleMonth.getFullYear()}`}
                  aria-selected={iso === value}
                  className={`arames-calendar-day${iso === value ? ' selected' : ''}${today ? ' today' : ''}`}
                  disabled={!!disabled}
                  key={iso}
                  role="gridcell"
                  type="button"
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
