import React from 'react';
import cn from 'classnames';
import styles from './button.scss';

interface IComponentProps {
  children?: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
  className?: string;
  title?: string;
}

// A real <button>: focusable, reachable by Tab and activated by Enter/Space.
// It was an <a> without href, which none of that applies to.
const Button = ({ children, onClick, className, title }: IComponentProps) => (
  <button type="button" className={cn(styles.button, className)} onClick={onClick} title={title}>
    {children}
  </button>
);

export default Button;
