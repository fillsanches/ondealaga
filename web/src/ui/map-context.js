import React, { createElement as h, useLayoutEffect, useRef, useState } from 'react';
import { Button, Input, Link } from './primitives.js';
import { t } from '../i18n.js';
import { countryName, mapProposalLink } from '../map-geography.js';


export function MapContext({ context, center, dismiss }) {
  const panel = useRef(null);
  const copyField = useRef(null);
  const [notice, setNotice] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const { point, position, country } = context;
  const name = countryName(country);
  const coordinates = `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;

  useLayoutEffect(() => {
    const node = panel.current;
    const edge = 8;
    const clamp = (value, size, limit) => Math.max(edge, Math.min(value, limit - size - edge));
    node.style.left = `${clamp(position.x, node.offsetWidth, node.parentElement.clientWidth)}px`;
    node.style.top = `${clamp(position.y, node.offsetHeight, node.parentElement.clientHeight)}px`;
  }, [position, notice, manualCopy]);

  useLayoutEffect(() => {
    panel.current.querySelector('button, a')?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (manualCopy) {
      copyField.current.focus({ preventScroll: true });
      copyField.current.select();
    }
  }, [manualCopy]);

  async function copyCoordinates() {
    try {
      await navigator.clipboard.writeText(coordinates);
      setNotice(t("Coordinates copied."));
    } catch {
      setManualCopy(true);
      setNotice(t("Copy the coordinates below."));
    }
  }

  return h('div', {
    className: 'map-context', ref: panel, role: 'group', 'aria-label': t("Options for this point"),
    onContextMenu: event => event.preventDefault(),
    onKeyDown: event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        dismiss();
      }
    },
  },
  country === 'BR'
    ? h(React.Fragment, null,
      h(Button, { kind: 'ghost', type: 'button', onClick: () => center(point) }, t("Center here")),
      h(Button, { kind: 'ghost', type: 'button', onClick: copyCoordinates }, t("Copy coordinates")),
      h(Button, { kind: 'ghost', type: 'button', onClick: () =>
        setNotice(t("Submitting annotations is in development.")) }, t("Add annotation")),
      h('span', { role: 'status' }, notice),
      manualCopy && h(Input, { labelText: t('Point coordinates'), ref: copyField, readOnly: true, value: coordinates,
        'aria-label': t("Point coordinates") }),
    )
    : h(React.Fragment, null,
      h(Link, { href: '/sobre' }, t("About")),
      h(Link, { href: mapProposalLink(country) }, name ? t('A map for {name}?', { name }) : t('A map for this region?')),
    ),
  );
}
