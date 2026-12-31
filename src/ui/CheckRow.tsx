import { Pressable, Text, View } from 'react-native';

import { useTheme } from './theme';

export function CheckRow(props: {
  title: string;
  details: string;
  checked: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { checked } = props;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={`${props.title}, ${props.details}`}
      onPress={props.onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: checked ? theme.accent : theme.border,
        backgroundColor: checked ? theme.reachedCard : theme.card,
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 6,
          borderWidth: 2,
          alignItems: 'center',
          justifyContent: 'center',
          borderColor: checked ? theme.accent : theme.muted,
          backgroundColor: checked ? theme.accent : 'transparent',
        }}
      >
        {checked ? <Text style={{ color: theme.onAccent, fontWeight: '700' }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{props.title}</Text>
        <Text style={{ color: theme.muted, fontSize: 14 }}>{props.details}</Text>
      </View>
    </Pressable>
  );
}
