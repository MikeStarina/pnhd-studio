'use client';
import { useEffect } from 'react';
import { applySeason } from './season';

/** Ставит метки сезона ещё раз после гидратации: см. applySeason */
const SeasonInit: React.FC = () => {
  useEffect(applySeason, []);
  return null;
};

export default SeasonInit;
