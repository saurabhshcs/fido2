import React from 'react';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {useAuth} from '../context/AuthContext';
import SplashScreen from '../screens/SplashScreen';
import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import BiometricEnrollmentScreen from '../screens/BiometricEnrollmentScreen';
import PasskeyListScreen from '../screens/PasskeyListScreen';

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
  BiometricEnrollment: undefined;
  PasskeyList: undefined;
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
  const {state} = useAuth();

  // Route new users through the enrolment prompt.
  // Users who have already enrolled (or skipped) go straight to Home.
  const initialRoute: keyof AppStackParamList = state.biometricEnrolled
    ? 'Home'
    : 'BiometricEnrollment';

  return (
    <AppStack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{headerShown: false}}>
      <AppStack.Screen name="BiometricEnrollment" component={BiometricEnrollmentScreen} />
      <AppStack.Screen name="Home" component={HomeScreen} />
      <AppStack.Screen name="PasskeyList" component={PasskeyListScreen} />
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
