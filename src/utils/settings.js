export const defaultSettings = {
  calendarFirst: false,
  reduceMotion: false,
  provider: null,
};

export function readSettings(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return {
      calendarFirst: saved?.calendarFirst === true,
      reduceMotion: saved?.reduceMotion === true,
      provider: saved?.provider || null,
    };
  } catch {
    return defaultSettings;
  }
}
