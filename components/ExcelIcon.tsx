import React from 'react';
import { Image } from 'react-native';

// Microsoft Office CDN, Excel 96px. Keep available when the device is offline.
const icon = require('@/assets/images/excel.png');

export default function ExcelIcon({ size = 24 }: { size?: number }) {
  return <Image source={icon} accessible={false} resizeMode="contain" style={{ width: size, height: size }} />;
}
