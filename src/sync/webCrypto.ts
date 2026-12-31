import { digest, getRandomValues, type CryptoDigestAlgorithm } from 'expo-crypto';

// Supabase protects the sign-in link with a random secret and its hash. React Native has no
// `crypto`, and without it Supabase would fall back to a guessable secret that isn't hashed.
if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues,
      subtle: {
        digest: (algorithm: CryptoDigestAlgorithm, data: BufferSource) => digest(algorithm, data),
      },
    },
  });
}
