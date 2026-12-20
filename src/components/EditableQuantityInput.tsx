import React, { useEffect, useState } from 'react';

interface EditableQuantityInputProps {
  value: number;
  moq: number;
  unit: string;
  disabled?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  className?: string;
  ariaLabel?: string;
  onCommit: (qty: number) => void;
  onInvalidHint?: (message: string | null) => void;
}

/**
 * Smooth numeric quantity input that never snaps mid-keystroke.
 * Accepts partial typing (e.g. typing "5" on the way to "50") and validates
 * against MOQ only on blur, Enter, or when focus leaves for ORDER NOW.
 */
export const EditableQuantityInput: React.FC<EditableQuantityInputProps> = ({
  value,
  moq,
  unit,
  disabled = false,
  inputRef,
  className = '',
  ariaLabel = 'Order quantity',
  onCommit,
  onInvalidHint,
}) => {
  const [text, setText] = useState<string>(String(value));
  const [isFocused, setIsFocused] = useState(false);

  // Sync external stepper/cart updates only while the user is not actively typing
  useEffect(() => {
    if (!isFocused) {
      setText(String(value));
    }
  }, [value, isFocused]);

  const commitValue = (raw: string) => {
    const trimmed = raw.trim();
    const isValidInt = /^-?\d+$/.test(trimmed);
    const parsed = isValidInt ? parseInt(trimmed, 10) : NaN;

    if (!isValidInt || Number.isNaN(parsed) || parsed < moq) {
      setText(String(moq));
      onCommit(moq);
      onInvalidHint?.(`Min order is ${moq} ${unit}`);
      return;
    }

    setText(String(parsed));
    onCommit(parsed);
    onInvalidHint?.(null);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      disabled={disabled}
      value={text}
      aria-label={ariaLabel}
      onFocus={(e) => {
        setIsFocused(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const next = e.target.value;
        // Allow empty string, optional leading minus, and digits while typing
        if (/^-?\d*$/.test(next)) {
          setText(next);
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        commitValue(text);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setText(String(value));
          onInvalidHint?.(null);
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
};
