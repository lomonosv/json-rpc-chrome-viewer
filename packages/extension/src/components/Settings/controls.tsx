import React from 'react';
import cn from 'classnames';
import styles from './settings.scss';

// Settings' own controls. Every one is a real input visually replaced, so the
// keyboard and screen readers get native semantics.

interface IToggleProps {
  id: string;
  checked: boolean;
  isDisabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const Toggle = ({ id, checked, isDisabled = false, onChange }: IToggleProps) => (
  <span className={cn(styles.toggle, { [styles.isDisabled]: isDisabled })}>
    <input
      id={id}
      type="checkbox"
      role="switch"
      aria-checked={checked}
      checked={checked}
      disabled={isDisabled}
      onChange={(e) => onChange(e.target.checked)}
    />
    <span className={styles.toggleTrack} aria-hidden="true" />
  </span>
);

export interface IChoice<T> {
  key: T;
  label: string;
  hint?: string;
  preview?: React.ReactNode;
}

interface IChoiceProps<T> {
  name: string;
  label: string;
  value: T;
  options: IChoice<T>[];
  isDisabled?: boolean;
  onChange: (value: T) => void;
}

export const Segmented = <T extends string | number>({
  name,
  label,
  value,
  options,
  isDisabled = false,
  onChange
}: IChoiceProps<T>) => (
  <div className={cn(styles.segmented, { [styles.isDisabled]: isDisabled })} role="radiogroup" aria-label={label}>
    {options.map((option) => (
      <label
        key={String(option.key)}
        className={cn(styles.segment, { [styles.isChecked]: option.key === value })}
        title={option.hint}
      >
        <input
          type="radio"
          name={name}
          checked={option.key === value}
          disabled={isDisabled}
          onChange={() => onChange(option.key)}
        />
        {option.label}
      </label>
    ))}
  </div>
);

export const Tiles = <T extends string | number>({
  name,
  label,
  value,
  options,
  isDisabled = false,
  onChange
}: IChoiceProps<T>) => (
  <div className={cn(styles.tiles, { [styles.isDisabled]: isDisabled })} role="radiogroup" aria-label={label}>
    {options.map((option) => (
      <label key={String(option.key)} className={cn(styles.tile, { [styles.isChecked]: option.key === value })}>
        <input
          type="radio"
          name={name}
          checked={option.key === value}
          disabled={isDisabled}
          onChange={() => onChange(option.key)}
        />
        <span className={styles.tilePreview} aria-hidden="true">
          {option.preview}
        </span>
        <span className={styles.tileLabel}>{option.label}</span>
        {option.hint && <span className={styles.tileHint}>{option.hint}</span>}
      </label>
    ))}
  </div>
);
