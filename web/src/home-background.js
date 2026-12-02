import React, { createElement as h, useEffect, useState } from 'react';
import { Link } from './ui/primitives.js';
import { t } from './i18n.js';


const photos = [
  ...['281514', '6420227', '311624', '27989044'].map(id => ({
    image: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg`,
    credit: 'Pexels',
    source: `https://www.pexels.com/photo/${id}/`,
  })),
  {
    image: 'https://images.unsplash.com/photo-1550759825-41ba5b154aa7',
    credit: 'Unsplash',
    source: 'https://images.unsplash.com/photo-1550759825-41ba5b154aa7',
  },
];

function photoUrl(photo, mobile) {
  const url = new URL(photo.image);
  url.searchParams.set('auto', 'format');
  url.searchParams.set('w', mobile ? '900' : '1920');
  return url.href;
}

export function HomeBackground() {
  const [photo, setPhoto] = useState(null);

  useEffect(() => {
    const media = matchMedia('(max-width: 760px)');
    const offset = Math.floor(Math.random() * photos.length);
    const orderedPhotos = [...photos.slice(offset), ...photos.slice(0, offset)];
    let revision = 0;

    function selectPhoto() {
      const current = ++revision;
      const mobile = media.matches;
      setPhoto(null);
      let landscape;

      function tryPhoto(index) {
        if (current !== revision) return;
        const candidate = orderedPhotos[index];
        if (!candidate) {
          if (mobile && landscape) setPhoto(landscape);
          return;
        }

        const image = new Image();
        const url = photoUrl(candidate, mobile);
        image.onload = () => {
          if (current !== revision) return;
          const portrait = image.naturalHeight > image.naturalWidth;
          const loaded = { ...candidate, url };
          if (portrait === mobile) {
            setPhoto(loaded);
            return;
          }
          if (!portrait) landscape ??= loaded;
          tryPhoto(index + 1);
        };
        image.onerror = () => tryPhoto(index + 1);
        image.src = url;
      }

      tryPhoto(0);
    }

    selectPhoto();
    media.addEventListener('change', selectPhoto);
    return () => {
      revision += 1;
      media.removeEventListener('change', selectPhoto);
    };
  }, []);

  if (!photo) return null;
  return h(React.Fragment, null,
    h('img', { src: photo.url, alt: '', className: 'home-photo' }),
    h(Link, { href: photo.source, className: 'photo-credit', target: '_blank', rel: 'noopener noreferrer' },
      t('Image via {credit}', { credit: photo.credit })),
  );
}
