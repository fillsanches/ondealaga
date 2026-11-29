import { t } from '../i18n.js';
import { Input } from './primitives.js';

const { createElement: h, useEffect, useId, useRef, useState } = globalThis.React;

export function Combobox({ id, name, defaultValue, options, ...inputProps }) {
  const [value, setValue] = useState(defaultValue);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const root = useRef(null);
  const input = useRef(null);
  const matching = filter ? options.filter(option => option.includes(filter)) : options;

  function showOptions() {
    setOpen(true);
    setFilter('');
    setActive(-1);
  }

  function select(option) {
    setValue(option);
    setOpen(false);
    input.current.focus();
  }

  useEffect(() => {
    if (open && active >= 0) {
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, active, listId]);

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const forward = event.key === 'ArrowDown';
      if (!open) {
        showOptions();
        setActive(forward ? 0 : options.length - 1);
      } else if (matching.length) {
        setActive(index => index === -1 && !forward
          ? matching.length - 1
          : Math.max(0, Math.min(matching.length - 1, index + (forward ? 1 : -1))));
      }
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === 'Enter' && open && matching[active] !== undefined) {
      event.preventDefault();
      select(matching[active]);
    }
  }

  return h('div', {
    className: 'combobox', ref: root,
    onBlur: event => {
      if (!root.current.contains(event.relatedTarget)) setOpen(false);
    },
  },
    h(Input, {
      ...inputProps, id, name, value, ref: input, role: 'combobox', autoComplete: 'off',
      'aria-expanded': open, 'aria-controls': open ? listId : undefined,
      'aria-autocomplete': 'list',
      'aria-activedescendant': open && matching[active] !== undefined ? `${listId}-${active}` : undefined,
      onFocus: event => {
        event.currentTarget.select();
      },
      onClick: () => { if (open) setOpen(false); else showOptions(); },
      onChange: event => {
        setValue(event.target.value);
        setFilter(event.target.value);
        setOpen(true);
        setActive(-1);
      },
      onKeyDown,
    }),
    open && h('div', { 'data-slot': 'combobox-content' },
      h('ul', { id: listId, role: 'listbox', 'aria-labelledby': inputProps['aria-labelledby'], 'data-slot': 'combobox-list' },
        ...matching.map((option, index) => h('li', {
          id: `${listId}-${index}`, key: option, role: 'option',
          'aria-selected': option === value, 'data-active': active === index,
          onMouseDown: event => event.preventDefault(),
          onClick: () => select(option),
        }, option)),
      ),
      !matching.length && h('p', { role: 'status', className: 'combobox-empty' }, t("No options available.")),
    ),
  );
}
