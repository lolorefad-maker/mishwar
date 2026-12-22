import React from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, radius } from '../lib/theme';
import { useI18n } from '../lib/i18n';
import { Row, Txt } from './ui';

export function Sheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const c = useTheme();
  const { isRTL, t } = useI18n();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', direction: isRTL ? 'rtl' : 'ltr' }}>
        <Pressable accessibilityLabel={t('cancel')} onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, backgroundColor: 'rgba(4,6,10,0.6)' }} />
        <View accessibilityViewIsModal style={{ maxHeight: height * 0.88, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: c.bg, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: 'center', marginTop: 10 }} />
          <Row style={{ justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 }}>
            <Txt size={20} weight="800">{title}</Txt>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('cancel')} hitSlop={4} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={20} color={c.text} />
            </Pressable>
          </Row>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 22 }}>{children}</ScrollView>
          {footer ? <View style={{ padding: 16, paddingBottom: 16 + bottom, borderTopWidth: 1, borderColor: c.line }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}
