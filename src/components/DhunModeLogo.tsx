import React from 'react';
import Svg, { Polygon } from 'react-native-svg';

// Ported directly from focus-mode-extension/icons/dhunmode-icon.svg (same source used for the
// Chrome Web Store listing and focus-mode-web's own Logo.jsx) — kept as real vector shapes via
// react-native-svg (already a dependency, used elsewhere for FocusScreen's countdown ring)
// rather than a rasterized PNG, so it stays crisp at any size this renders at.
type Props = { size?: number };

export default function DhunModeLogo({ size = 40 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 300 300">
      <Polygon fill="#1c4170" points="148.9,8.3 201.0,37.4 146.1,69.9 146.1,139.9 78.9,178.0 78.9,112.5 90.6,105.8 90.6,41.9" />
      <Polygon fill="#5c7e9f" points="81.7,47.5 23.4,81.1 70.5,108.0 81.7,101.8" />
      <Polygon fill="#516892" points="213.1,43.6 160.6,73.3 225.0,110.2 277.1,81.1" />
      <Polygon fill="#334454" points="154.8,81.1 221.3,119.2 221.3,178.0 154.8,139.9" />
      <Polygon fill="#1c4170" points="230.6,119.2 282.7,89.0 283.3,217.8 231.0,246.9" />
      <Polygon fill="#1c4170" points="16.7,88.4 69.4,118.1 69.4,187.5 123.7,220.0 74.4,250.2 16.7,217.8" />
      <Polygon fill="#52678b" points="85.0,185.3 150.6,148.3 149.4,223.9" />
      <Polygon fill="#304a69" points="150.6,148.3 215.5,186.4 149.4,223.9" />
      <Polygon fill="#1c4170" points="221.3,194.2 154.8,231.8 154.8,291.7 221.7,253.0" />
      <Polygon fill="#334454" points="82.8,254.7 132.6,226.2 145.0,231.2 145.5,291.7" />
    </Svg>
  );
}
