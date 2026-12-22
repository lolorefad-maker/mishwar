import React, { useCallback, useState } from 'react';
import { Stack, useFocusEffect } from 'expo-router';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { Screen, Txt, Row, Card, Button, H2 } from '../components/ui';

/** Trust & safety console (admins only — the API enforces it). */
export default function Admin() {
  const c = useTheme();
  const [o, setO] = useState<any>(null);
  const [kyc, setKyc] = useState<any[]>([]);
  const [cars, setCars] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [charges, setCharges] = useState<any[]>([]);
  const load = useCallback(() => {
    api('/v1/admin/charges').then((r) => setCharges(r.items));
    api('/v1/admin/overview').then(setO);
    api('/v1/admin/kyc').then((r) => setKyc(r.items));
    api('/v1/admin/cars/pending').then((r) => setCars(r.items));
    api('/v1/admin/reports').then((r) => setReports(r.items));
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const act = (path: string, body: any) => api(path, { body }).then(load);

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Admin' }} />
      {o ? (
        <Card>
          <Row style={{ flexWrap: 'wrap', gap: 14 }}>
            {[['Users', o.users], ['KYC', o.kycPending], ['Cars', o.carsPending], ['Reports', o.reportsOpen], ['Claims', o.claimsOpen], ['Active', o.activeTrips], ['GMV', `${o.gmv} JOD`]].map(([k, v]) => (
              <Txt key={k}><Txt muted size={12}>{k} </Txt><Txt weight="800">{v}</Txt></Txt>
            ))}
          </Row>
          <Txt color={o.auditChain.ok ? c.primary : c.danger} weight="700">Audit chain: {o.auditChain.ok ? `intact (${o.auditChain.entries})` : `BROKEN at #${o.auditChain.brokenAt}`}</Txt>
        </Card>
      ) : null}
      <H2>ID verification</H2>
      {kyc.map((u) => (
        <Card key={u.id}><Txt weight="700">{u.name} · {u.age}y</Txt><Txt size={12} muted>{u.email} · licence {u.license_issued}</Txt>
          <Row><Button small title="Approve" onPress={() => act(`/v1/admin/kyc/${u.id}/decision`, { approve: true })} /><Button small variant="ghost" title="Reject" onPress={() => act(`/v1/admin/kyc/${u.id}/decision`, { approve: false, note: 'Photos unclear, please retake.' })} /></Row>
        </Card>
      ))}
      <H2>Listings</H2>
      {cars.map((x) => (
        <Card key={x.id}><Txt weight="700">{x.make} {x.model} {x.year} · {x.city}</Txt><Txt size={12} muted>{x.host} · {x.price_day} JOD</Txt>
          <Row><Button small title="Approve" onPress={() => act(`/v1/admin/cars/${x.id}/decision`, { approve: true })} /><Button small variant="ghost" title="Reject" onPress={() => act(`/v1/admin/cars/${x.id}/decision`, { approve: false })} /></Row>
        </Card>
      ))}
      <H2>Disputed charges</H2>
      {charges.map((x) => (
        <Card key={x.id}><Txt weight="700">{x.kind} · {x.amount} JOD</Txt><Txt size={12} muted>{x.host}: {x.note}</Txt><Txt size={12} muted>{x.guest}: {x.disputeReason}</Txt>
          <Row><Button small title="Full" onPress={() => act(`/v1/admin/charges/${x.id}/resolve`, { amount: x.amount })} /><Button small variant="ghost" title="Half" onPress={() => act(`/v1/admin/charges/${x.id}/resolve`, { amount: Math.round(x.amount * 50) / 100 })} /><Button small variant="ghost" title="Dismiss" onPress={() => act(`/v1/admin/charges/${x.id}/resolve`, { amount: 0 })} /></Row>
        </Card>
      ))}
      <H2>Reports</H2>
      {reports.map((r) => (
        <Card key={r.id}><Txt weight="700">{r.target_type} · {r.reason}</Txt><Txt size={12} muted>{r.details || r.target_id}</Txt>
          <Row><Button small variant="ghost" title="Dismiss" onPress={() => act(`/v1/admin/reports/${r.id}/resolve`, { action: 'dismiss' })} />
            <Button small variant="danger" title={r.target_type === 'user' ? 'Suspend' : 'Hide'} onPress={() => act(`/v1/admin/reports/${r.id}/resolve`, { action: r.target_type === 'user' ? 'suspend_user' : 'hide_content' })} /></Row>
        </Card>
      ))}
    </Screen>
  );
}
