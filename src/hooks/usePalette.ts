'use client';

import { useSyncExternalStore } from 'react';
import {
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
  PRIMARY_ATTRIBUTE,
  SECONDARY_ATTRIBUTE,
} from '@/constants';
import type { PrimaryColor, SecondaryColor } from '@/types';
import {
  resolvePrimary,
  resolveSecondary,
  storePrimary,
  storeSecondary,
} from '@/utils';

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [PRIMARY_ATTRIBUTE, SECONDARY_ATTRIBUTE],
  });
  return () => observer.disconnect();
};

const attribute = (name: string) => document.documentElement.getAttribute(name);

const readPrimary = () => resolvePrimary(attribute(PRIMARY_ATTRIBUTE));
const readSecondary = () => resolveSecondary(attribute(SECONDARY_ATTRIBUTE));
const serverPrimary = (): PrimaryColor => DEFAULT_PRIMARY;
const serverSecondary = (): SecondaryColor => DEFAULT_SECONDARY;

/**
 * Like the theme, the brand colors live on `<html>` (`data-primary`,
 * `data-secondary`): the inline script owns the first value and CSS paints it.
 * The hook reads the attributes so a switch can show the current choice; the
 * server render uses the defaults, then the page's own values take over.
 */
export const usePalette = () => {
  const primary = useSyncExternalStore(subscribe, readPrimary, serverPrimary);
  const secondary = useSyncExternalStore(
    subscribe,
    readSecondary,
    serverSecondary,
  );

  const setPrimary = (color: PrimaryColor) => {
    document.documentElement.setAttribute(PRIMARY_ATTRIBUTE, color);
    storePrimary(color);
  };

  const setSecondary = (color: SecondaryColor) => {
    document.documentElement.setAttribute(SECONDARY_ATTRIBUTE, color);
    storeSecondary(color);
  };

  return { primary, secondary, setPrimary, setSecondary };
};
