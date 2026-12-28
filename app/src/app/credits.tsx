import React from 'react';
import { Linking, View } from 'react-native';
import { Stack } from 'expo-router';
import { useL } from '../lib/i18n';
import { PHOTO_CREDITS } from '../lib/photoCredits';
import { Button, Card, H1, Row, Screen, Txt } from '../components/ui';

/** Names the photographers of the demo photos and links each photo's page and licence, as the licences ask. */
export default function Credits() {
  const L = useL();
  const title = L('حقوق الصور', 'Photo credits');
  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title }} />
      <H1>{title}</H1>
      <Txt muted>{L('صور السيارات التجريبية من Wikimedia Commons، برخص بتسمح باستخدامها. قصّيناها أو وسّعنا أطرافها، وعدّلنا إضاءتها، وأخفينا أرقام اللوحات.', 'The demo car photos come from Wikimedia Commons under licences that allow reuse. We cropped or slightly extended them, adjusted the light and hid number plates.')}</Txt>
      {PHOTO_CREDITS.map((p) => (
        <Card key={p.car}>
          <View style={{ gap: 2 }}><Txt size={17} weight="700">{p.car}</Txt><Txt size={14}>{p.creator}</Txt><Txt size={13} muted>{p.title}</Txt></View>
          <Row style={{ flexWrap: 'wrap' }}>
            <Button small variant="ghost" icon="image-outline" title={L('الصورة الأصلية', 'Original photo')} onPress={() => Linking.openURL(p.page)} />
            {p.licenseUrl ? <Button small variant="ghost" icon="document-text-outline" title={p.license} onPress={() => Linking.openURL(p.licenseUrl)} /> : <Txt size={13} muted>{p.license}</Txt>}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
