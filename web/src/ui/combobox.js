import { createElement as h } from 'react';
import { ComboBox } from '@carbon/react';
import { t } from '../i18n.js';

const labels = {
  'open.menu': 'Open suggestions',
  'close.menu': 'Close suggestions',
  'clear.selection': 'Clear selection',
};

export function Combobox({ id, name, defaultValue, options, 'aria-labelledby': labelledBy }) {
  return h(ComboBox, {
    id,
    items: options,
    initialSelectedItem: defaultValue,
    allowCustomValue: true,
    size: 'sm',
    className: 'year-combobox',
    onChange: () => {},
    inputProps: {
      name, inputMode: 'numeric', maxLength: 4,
      'aria-labelledby': labelledBy,
    },
    translateWithId: id => labels[id] ? t(labels[id]) : id,
  });
}
