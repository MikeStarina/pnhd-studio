import React from 'react';
import TelegramLink from '@/components/shared-components/telegram-link/telegram-link';
import { siteContacts } from './contacts';

type Social = (typeof siteContacts.socials)[number];

/** Ссылка на соцсеть студии. Telegram ведёт на бота с номером визита Roistat: по нему сделке ставится источник. */
const SocialLink: React.FC<{ social: Social } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>> = ({
  social,
  ...rest
}) =>
  social.icon === 'telegram' ? (
    <TelegramLink {...rest} />
  ) : (
    <a {...rest} href={social.href} target="_blank" rel="noopener noreferrer" />
  );

export default SocialLink;
