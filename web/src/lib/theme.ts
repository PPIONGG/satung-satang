export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

export const applyStoredThemeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;
