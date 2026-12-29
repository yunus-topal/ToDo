import 'expo-router/entry';

import { registerWidgetTaskHandler } from 'react-native-android-widget';

import { handleWidget } from './src/widget/handler';

registerWidgetTaskHandler(handleWidget);
