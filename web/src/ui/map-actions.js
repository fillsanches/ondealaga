import { createElement as h, useEffect, useRef, useState } from 'react';
import { Button, Input, Link } from './primitives.js';
import { Icon } from './icons.js';
import { t } from '../i18n.js';
import { countryAt } from '../map-geography.js';
import { mapLink } from '../map-view.js';
import { usePreference } from '../preferences.js';


export function MapAction({ icon, label, ...props }) {
  return h(Button, {
    type: 'button', className: 'map-action', title: label, 'aria-label': label, ...props,
  }, h(Icon, { name: icon, className: 'map-action-icon' }));
}

export function MapZoom({ map }) {
  return h('div', { className: 'map-zoom', role: 'group', 'aria-label': t('Zoom controls') },
    h(MapAction, { icon: 'plus', label: t('Zoom in'), onClick: () => map.current?.zoomIn() }),
    h(MapAction, { icon: 'dash-lg', label: t('Zoom out'), onClick: () => map.current?.zoomOut() }),
  );
}

export function MapActions({ getView }) {
  const [notice, setNotice] = useState(null);
  const [collapsed, setCollapsed] = usePreference('mapToolsCollapsed', false);
  const manualLink = useRef(null);

  useEffect(() => {
    if (notice?.url) {
      manualLink.current?.focus();
      manualLink.current?.select();
    }
  }, [notice]);

  async function copyLink(url) {
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ text: t("Link copied.") });
    } catch {
      setNotice({ text: t("Copy the map link."), url });
    }
  }

  async function sendView() {
    const view = getView();
    if (!view) {
      setNotice({ text: t("The map view is unavailable.") });
      return;
    }
    const url = mapLink(location.href, view);
    if (navigator.share) {
      try {
        await navigator.share({ title: t("Onde Alaga · Map view"), url });
        setNotice(null);
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await copyLink(url);
  }

  function reportFlood() {
    const view = getView();
    setNotice({ text: view && countryAt(view) === 'BR'
      ? t("Flood reporting will be available in a later release.")
      : t("Flood reporting is limited to Brazil.") });
  }

  return h('div', { className: 'map-tools', 'data-collapsed': collapsed },
    h('div', { className: 'map-toolbar' },
      h('div', { id: 'map-actions', className: 'map-toolbar-items', role: 'group',
        'aria-label': t("Map actions"), hidden: collapsed },
        h(MapAction, { icon: 'geo-alt', label: t("Report a flood"), onClick: reportFlood }),
        h(MapAction, { icon: 'bookmark', label: t("Save view"), onClick: () =>
          setNotice({ text: t("Saving views will be available in a later release.") }) }),
        h(MapAction, { icon: 'star', label: t("Add to favorites (sign-in required)"), onClick: () =>
          setNotice({ text: t("Favorites require sign-in. This feature is in development."), login: true }) }),
        h(MapAction, { icon: 'share', label: t("Share map"), onClick: () =>
          copyLink(mapLink(location.href)) }),
        h(MapAction, { icon: 'send', label: t("Share current view"), onClick: sendView }),
        h(MapAction, { icon: 'speedometer2', label: t("Dashboard"), onClick: () =>
          setNotice({ text: t("The dashboard will be available in a later release.") }) }),
      ),
      h(MapAction, {
        icon: collapsed ? 'tools' : 'dash-lg', label: collapsed ? t("Open map tools") : t("Minimize map tools"),
        'aria-controls': 'map-actions', 'aria-expanded': !collapsed, 'data-tools-toggle': true,
        onClick: () => { setCollapsed(!collapsed); setNotice(null); },
      }),
    ),
    h('div', { className: 'map-action-feedback', hidden: !notice },
      h('span', { role: 'status' }, notice?.text),
      notice?.login && h(Link, { href: '/entrar' }, t("Sign in")),
      notice?.url && h(Input, { labelText: t('Map link'),
        ref: manualLink, readOnly: true, value: notice.url, 'aria-label': t("Map link"),
      }),
    ),
  );
}
