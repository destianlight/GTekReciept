import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackScreenProps } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { initDb } from './src/lib/db';
import { startScanQueueWorker } from './src/lib/scanQueue';
import { BookContext } from './src/BookContext';
import { ThemeProvider, useTheme } from './src/theme';
import { Icon, IconName } from './src/components/Icon';
import { QueueBadge } from './src/components/QueueBadge';
import type { RootStackParamList, TabParamList } from './src/navigation';
import BooksScreen from './src/screens/BooksScreen';
import ReceiptsScreen from './src/screens/ReceiptsScreen';
import ScanScreen from './src/screens/ScanScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import ReviewScreen from './src/screens/ReviewScreen';
import ReceiptScreen from './src/screens/ReceiptScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ScanQueueScreen from './src/screens/ScanQueueScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

const tabIcon =
  (name: IconName) =>
  ({ color, focused }: { color: string; focused: boolean }) => <Icon name={name} size={focused ? 24 : 22} color={color} strokeWidth={focused ? 2.3 : 2} />;

function BookTabs({ route }: NativeStackScreenProps<RootStackParamList, 'Book'>) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <BookContext.Provider value={route.params}>
      <Tabs.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          // Android draws the app behind its navigation buttons, so the tab bar grows by the bottom inset.
          tabBarStyle: {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            height: 64 + insets.bottom,
            paddingTop: 6,
            paddingBottom: insets.bottom,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginBottom: 4 },
        }}
      >
        <Tabs.Screen name="Receipts" component={ReceiptsScreen} options={{ tabBarIcon: tabIcon('receipt') }} />
        <Tabs.Screen name="Scan" component={ScanScreen} options={{ tabBarIcon: tabIcon('scan') }} />
        <Tabs.Screen name="Reports" component={ReportsScreen} options={{ tabBarIcon: tabIcon('chart') }} />
      </Tabs.Navigator>
    </BookContext.Provider>
  );
}

function Root() {
  const { colors, dark } = useTheme();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    initDb().then(() => {
      startScanQueueWorker();
      setReady(true);
    });
  }, []);

  const navTheme = useMemo<Theme>(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.bg,
        card: colors.card,
        text: colors.text,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [dark, colors]);

  if (!ready)
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );

  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack.Navigator
        screenOptions={({ navigation }) => ({
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          headerStyle: { backgroundColor: colors.card },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          headerRight: () => (
            <Pressable onPress={() => navigation.navigate('Settings')} hitSlop={12} style={{ padding: 4 }}>
              <Icon name="settings" size={22} color={colors.text} />
            </Pressable>
          ),
        })}
      >
        <Stack.Screen name="Books" component={BooksScreen} options={{ title: 'Books' }} />
        <Stack.Screen
          name="Book"
          component={BookTabs}
          options={({ route, navigation }) => ({
            title: route.params.name,
            headerRight: () => (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <QueueBadge bookId={route.params.bookId} onPress={() => navigation.navigate('ScanQueue', { bookId: route.params.bookId })} />
                <Pressable onPress={() => navigation.navigate('Settings')} hitSlop={12} style={{ padding: 4 }}>
                  <Icon name="settings" size={22} color={colors.text} />
                </Pressable>
              </View>
            ),
          })}
        />
        <Stack.Screen name="Review" component={ReviewScreen} options={{ title: 'Review receipt' }} />
        <Stack.Screen name="ScanQueue" component={ScanQueueScreen} options={{ title: 'Scan queue' }} />
        <Stack.Screen name="Receipt" component={ReceiptScreen} options={{ title: 'Receipt' }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings', headerRight: undefined }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Root />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
