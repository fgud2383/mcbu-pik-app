import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

import { ThemeProvider, useTheme } from './src/theme/theme';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { PendingApprovalScreen } from './src/screens/PendingApprovalScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { OperationsScreen } from './src/screens/OperationsScreen';
import { ScannerScreen } from './src/screens/ScannerScreen';
import { ClubHubScreen } from './src/screens/ClubHubScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

const Tab = createBottomTabNavigator();

function RootNavigator() {
  const { user, loading } = useAuth();
  const { palette, isDark } = useTheme();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: palette.bg }}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  if (!user) return <LoginScreen />;
  if (user.status !== 'APPROVED') return <PendingApprovalScreen />;

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      background: palette.bg,
      card: palette.tabBar,
      text: palette.text,
      border: palette.cardBorder,
      primary: palette.primary,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerStyle: { backgroundColor: palette.tabBar },
          headerTintColor: palette.text,
          tabBarStyle: { backgroundColor: palette.tabBar, borderTopColor: palette.cardBorder, height: 62, paddingBottom: 8 },
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarIcon: ({ color, size }) => {
            const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
              Genel: 'grid-outline',
              Operasyon: 'construct-outline',
              QR: 'qr-code-outline',
              Kulup: 'people-outline',
              Profil: 'person-circle-outline',
            };
            return <Ionicons name={icons[route.name] || 'ellipse-outline'} size={size} color={color} />;
          },
        })}
      >
        <Tab.Screen name="Genel" component={DashboardScreen} options={{ title: 'Genel Bakış' }} />
        <Tab.Screen name="Operasyon" component={OperationsScreen} options={{ title: 'Envanter & Görev' }} />
        <Tab.Screen name="QR" component={ScannerScreen} options={{ title: 'QR Okut' }} />
        <Tab.Screen name="Kulup" component={ClubHubScreen} options={{ title: 'Kulüp Merkezi' }} />
        <Tab.Screen name="Profil" component={ProfileScreen} options={{ title: 'Kimlik & Notlar' }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
