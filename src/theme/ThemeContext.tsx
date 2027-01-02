import React, { createContext, useContext, useMemo } from 'react';
import {
  detectDeviceDesign,
  getFluidTheme,
  type DesignMode,
  type FluidTheme,
  type ResolvedDesign,
} from './fluidTheme';

interface ThemeContextValue {
  theme: FluidTheme;
  designMode: DesignMode;
  detectedDesign: ResolvedDesign;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: getFluidTheme('auto'),
  designMode: 'auto',
  detectedDesign: detectDeviceDesign(),
});

export function FluidThemeProvider({
  designMode,
  children,
}: {
  designMode: DesignMode;
  children: React.ReactNode;
}) {
  const detectedDesign = useMemo(() => detectDeviceDesign(), []);
  const value = useMemo(
    () => ({
      theme: getFluidTheme(designMode),
      designMode,
      detectedDesign,
    }),
    [designMode, detectedDesign]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useFluidTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
