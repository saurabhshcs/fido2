module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    [
      'module-resolver',
      {
        root: ['.'],
        extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
        alias: {
          '@screens': './src/screens',
          '@components': './src/components',
          '@theme': './src/theme',
          '@navigation': './src/navigation',
          '@hooks': './src/hooks',
        },
      },
    ],
  ],
};
