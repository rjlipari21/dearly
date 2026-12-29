export const Platform = {
  OS: 'web',
  select: <T>(map: Record<string, T>) => map.web ?? map.default,
};
