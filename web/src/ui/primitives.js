import { t } from '../i18n.js';
const { createElement: h, forwardRef } = globalThis.React;

export function Button({ variant = 'default', type = 'button', ...props }) {
  return h('button', { ...props, type, 'data-slot': 'button', 'data-variant': variant });
}

export const Input = forwardRef((props, ref) => h('input', { ...props, ref, 'data-slot': 'input' }));

export function NativeSelect(props) {
  return h('select', { ...props, 'data-slot': 'native-select' });
}

export function Card({ as = 'div', ...props }) {
  return h(as, { ...props, 'data-slot': 'card' });
}

export function Badge(props) {
  return h('span', { ...props, 'data-slot': 'badge' });
}

export function Alert(props) {
  return h('div', { ...props, role: 'alert', 'data-slot': 'alert' });
}

export function AdSlot() {
  return h(Card, { className: 'ad-slot' }, t("Advertisement"));
}
