import { openDatabaseAsync } from 'expo-sqlite';

// In a browser, SQLite can only be used synchronously once its worker has loaded.
void openDatabaseAsync(':memory:').then(() => require('expo-router/entry'));
