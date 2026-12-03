import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '../components/PrimaryButton';
import { VersionNote } from '../components/VersionNote';
import {
  hasNotificationPermission,
  requestNotificationPermission,
} from '../notifications/notifications';
import { useAppColors } from '../theme';

function Section({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  const colors = useAppColors();
  return (
    <View style={styles.section}>
      <Text
        style={[styles.sectionTitle, { color: colors.text }]}
        accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.body, { color: colors.secondaryText }]}>{body}</Text>
    </View>
  );
}

export function HelpScreen() {
  const colors = useAppColors();
  const [notificationsOn, setNotificationsOn] = useState<boolean | null>(null);

  useEffect(() => {
    void hasNotificationPermission().then(setNotificationsOn);
  }, []);

  const enableNotifications = useCallback(() => {
    void (async () => {
      setNotificationsOn(await requestNotificationPermission());
    })();
  }, []);

  return (
    <ScrollView
      style={{ backgroundColor: colors.groupedBackground }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}>
      <Section
        title="Pairing"
        body="Show the pairing QR code in the Neha Captcha desktop app and scan it from the Pair a PC screen. Your phone and PC must be on the same local network, and the desktop app must be allowed through the PC firewall."
      />
      <Section
        title="Notifications"
        body="The app's own notifications are local and only work while it is running. When the system suspends it in the background, the connection to your PC pauses and it can show no alert."
      />
      {notificationsOn === false && (
        <View style={styles.actions}>
          <PrimaryButton
            title="Enable Notifications"
            onPress={enableNotifications}
            accessibilityHint="Asks for permission to show captcha alerts while the app is open"
          />
        </View>
      )}
      <Section
        title="Alerts while the app is closed"
        body="For an alert when this app is closed, turn on Remote alerts in the desktop app's settings, then turn on alerts on the paired PC's screen here and subscribe the free ntfy app to the topic shown. The alert travels over the internet through the ntfy server and never contains the captcha picture or answer."
      />
      <Section
        title="Answering from the phone"
        body="When Allow answers is on in the desktop app's settings, what you type here is entered in the game key by key, and a tap or drag on the captcha image is repeated there. Otherwise the captcha is shown here for reference and you solve it in the game on your PC."
      />
      <Section
        title="Pausing a macro"
        body="When a macro pause key is set in the desktop app, the PC's screen here has a Pause Macro button that presses that key on the PC. The PC cannot read the macro tool, so check that the macro really stopped."
      />
      <Section
        title="Re-pairing"
        body="If the PC stops recognizing this phone, remove the saved PC from the list and pair again with a fresh QR code."
      />
      <VersionNote />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 6,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
  },
  actions: {
    marginBottom: 20,
  },
});
