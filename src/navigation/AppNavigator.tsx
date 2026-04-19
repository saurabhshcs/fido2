import React from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {useAuth} from '../context/AuthContext';
import SplashScreen from '../screens/SplashScreen';
import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';

// ---------------------------------------------------------------------------
// Param lists
// ---------------------------------------------------------------------------

/** Screens shown before authentication (or while restoring session). */
export type AuthStackParamList = {
  Login: undefined;
};

/** Screens shown after successful authentication. */
export type AppStackParamList = {
  Home: undefined;
  // Phase 2: PasskeyRegister: undefined;
  // Phase 2: PasskeyList: undefined;
};

// ---------------------------------------------------------------------------
// Navigators
// ---------------------------------------------------------------------------

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{headerShown: false}}>
      <AuthStack.Screen name="Login" component={LoginScreen} />
    </AuthStack.Navigator>
  );
}

function AppNavigatorStack() {
  return (
    <AppStack.Navigator screenOptions={{headerShown: false}}>
      <AppStack.Screen name="Home" component={HomeScreen} />
    </AppStack.Navigator>
  );
}

// ---------------------------------------------------------------------------
// Root navigator — reads AuthContext to decide which stack to render
// ---------------------------------------------------------------------------

const AppNavigator: React.FC = () => {
  const {state} = useAuth();

  // While checking an existing session, show the Splash screen directly.
  // This avoids a flash of the Login screen on app relaunch.
  if (state.status === 'initializing') {
    return <SplashScreen />;
  }

  return state.status === 'authenticated' ? <AppNavigatorStack /> : <AuthNavigator />;
};

export default AppNavigator;
