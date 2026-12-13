import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackScreenProps } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initDb } from './src/lib/db';
import { BookContext } from './src/BookContext';
import { colors } from './src/components/ui';
import type { RootStackParamList, TabParamList } from './src/navigation';
import BooksScreen from './src/screens/BooksScreen';
import ReceiptsScreen from './src/screens/ReceiptsScreen';
import ScanScreen from './src/screens/ScanScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import ReviewScreen from './src/screens/ReviewScreen';
import ReceiptScreen from './src/screens/ReceiptScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<TabParamList>();

const tabIcon = (glyph: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;

function BookTabs({ route }: NativeStackScreenProps<RootStackParamList, 'Book'>) {
  return (
    <BookContext.Provider value={route.params}>
      <Tabs.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary }}>
        <Tabs.Screen name="Receipts" component={ReceiptsScreen} options={{ tabBarIcon: tabIcon('☰') }} />
        <Tabs.Screen name="Scan" component={ScanScreen} options={{ tabBarIcon: tabIcon('▣') }} />
        <Tabs.Screen name="Reports" component={ReportsScreen} options={{ tabBarIcon: tabIcon('◔') }} />
      </Tabs.Navigator>
    </BookContext.Provider>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    initDb().then(() => setReady(true));
  }, []);

  if (!ready)
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <Stack.Navigator
          screenOptions={({ navigation }) => ({
            headerTintColor: colors.primary,
            headerTitleStyle: { color: colors.text },
            headerRight: () => (
              <Pressable onPress={() => navigation.navigate('Settings')} hitSlop={10}>
                <Text style={{ color: colors.primary, fontSize: 15 }}>Settings</Text>
              </Pressable>
            ),
          })}
        >
          <Stack.Screen name="Books" component={BooksScreen} options={{ title: 'Books' }} />
          <Stack.Screen name="Book" component={BookTabs} options={({ route }) => ({ title: route.params.name })} />
          <Stack.Screen name="Review" component={ReviewScreen} options={{ title: 'Review receipt' }} />
          <Stack.Screen name="Receipt" component={ReceiptScreen} options={{ title: 'Receipt' }} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings', headerRight: undefined }} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
