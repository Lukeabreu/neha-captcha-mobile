import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  useNavigation,
} from '@react-navigation/native';
import {
  createNativeStackNavigator,
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import React from 'react';
import { Button, StatusBar, useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RootStackParamList } from './src/navigation/types';
import { CaptchaScreen } from './src/screens/CaptchaScreen';
import { HelpScreen } from './src/screens/HelpScreen';
import { PairIntroScreen } from './src/screens/PairIntroScreen';
import { PairSetupScreen } from './src/screens/PairSetupScreen';
import { PcListScreen } from './src/screens/PcListScreen';
import { RenamePcScreen } from './src/screens/RenamePcScreen';
import { ScanQrScreen } from './src/screens/ScanQrScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

function HelpHeaderButton(): React.JSX.Element {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return (
    <Button
      title="Help"
      onPress={() => navigation.navigate('Help')}
      accessibilityLabel="Help"
    />
  );
}

function App(): React.JSX.Element {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <NavigationContainer theme={isDark ? DarkTheme : DefaultTheme}>
        <Stack.Navigator>
          <Stack.Screen
            name="Home"
            component={PcListScreen}
            options={{
              title: 'Neha Captcha',
              headerLargeTitle: true,
              headerRight: HelpHeaderButton,
            }}
          />
          <Stack.Screen
            name="PairIntro"
            component={PairIntroScreen}
            options={{ title: 'Pair a PC' }}
          />
          <Stack.Screen
            name="ScanQr"
            component={ScanQrScreen}
            options={{ title: 'Scan QR Code' }}
          />
          <Stack.Screen
            name="PairSetup"
            component={PairSetupScreen}
            options={{ title: 'Name This PC' }}
          />
          <Stack.Screen
            name="Captcha"
            component={CaptchaScreen}
            options={{ title: 'Captcha' }}
          />
          <Stack.Screen
            name="RenamePc"
            component={RenamePcScreen}
            options={{ title: 'Rename PC', presentation: 'modal' }}
          />
          <Stack.Screen
            name="Help"
            component={HelpScreen}
            options={{ title: 'Help', presentation: 'modal' }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

export default App;
