import { Children, createElement as h, forwardRef, isValidElement } from 'react';
import {
  Button as CarbonButton, InlineNotification, Link as CarbonLink, Select, Tag, TextInput, Tile,
} from '@carbon/react';
import { t } from '../i18n.js';

export function Button({ variant = 'default', size = 'md', ...props }) {
  return h(CarbonButton, { kind: variant === 'outline' ? 'tertiary' : 'primary', size, ...props });
}

export function Link({ children, ...props }) {
  return h(CarbonLink, props, children);
}

export const Input = forwardRef(function Input({ labelText, ...props }, ref) {
  return h(TextInput, { size: 'md', hideLabel: true, labelText, ...props, ref });
});

export function NativeSelect({ labelText, children, ...props }) {
  return h(Select, { size: 'sm', hideLabel: true, labelText, ...props }, children);
}

export function Card({ as = 'div', className = '', ...props }) {
  return h(Tile, { role: as === 'aside' ? 'complementary' : undefined, className: `site-tile ${className}`, ...props });
}

export function Badge({ children, ...props }) {
  return h(Tag, { size: 'sm', ...props }, children);
}

export function Alert({ children, className = '' }) {
  const content = Children.toArray(children);
  const text = content.filter(item => typeof item === 'string').join('').trim();
  return h('div', { className: `site-alert ${className}` },
    h(InlineNotification, { kind: 'error', lowContrast: true, hideCloseButton: true, title: text }),
    ...content.filter(isValidElement),
  );
}

export function AdSlot() {
  return h(Card, { className: 'ad-slot' }, t('Advertisement'));
}
