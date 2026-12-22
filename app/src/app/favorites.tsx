import React, { useCallback, useState } from 'react';
import { Stack, useFocusEffect } from 'expo-router';
import { api } from '../lib/api';
import { useL } from '../lib/i18n';
import { Screen, Empty, ErrorBox } from '../components/ui';
import { CarCard, Car } from '../components/CarCard';

export default function Favorites() {
  const L = useL();
  const [cars, setCars] = useState<Car[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { api('/v1/users/me/favorites/cars').then((r) => setCars(r.items)).catch((e) => setErr(e.message)); }, []));
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: L('المفضلة', 'Favourites') }} />
      <ErrorBox text={err} />
      {cars && !cars.length ? <Empty icon="heart-outline" text={L('اضغط القلب على أي سيارة عشان تحفظها هون.', 'Tap the heart on a car to keep it here.')} /> : null}
      {cars?.map((c) => <CarCard key={c.id} car={c} />)}
    </Screen>
  );
}
