import { createElement as h } from 'react';
import {
  Add, Bookmark, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  Dashboard, Favorite, Flood, Globe, Information, Launch, Layers, Location,
  Maximize, Minimize, Document, Phone, Send, Share, Subtract, Tools, WarningAlt,
} from '@carbon/icons-react';

const icons = {
  'arrows-fullscreen': Maximize,
  'fullscreen-exit': Minimize,
  'geo-alt': Location,
  bookmark: Bookmark,
  star: Favorite,
  share: Share,
  send: Send,
  speedometer2: Dashboard,
  tools: Tools,
  'dash-lg': Subtract,
  layers: Layers,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'chevron-down': ChevronDown,
  water: Flood,
  globe2: Globe,
  'info-circle': Information,
  'exclamation-triangle': WarningAlt,
  'telephone-fill': Phone,
  newspaper: Document,
  'heart-fill': Favorite,
  'box-arrow-up-right': Launch,
  plus: Add,
};

export function Icon({ name, ...props }) {
  return h(icons[name], { 'aria-hidden': true, ...props });
}
