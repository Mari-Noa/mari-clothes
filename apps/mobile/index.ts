import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);

// On the web: the service worker makes the app installable, work offline, and receive notifications.
if (Platform.OS === 'web' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
