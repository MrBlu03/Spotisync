import React, { createContext, useContext, useReducer, useEffect } from 'react';

const ThemeContext = createContext();

const initialState = {
  theme: 'dark', // 'light' | 'dark' | 'auto'
  isDark: true,
  colors: {
    primary: '#1db954',
    secondary: '#ff6b6b',
    background: '#0f0f0f',
    surface: '#1a1a1a',
    text: '#ffffff',
  },
  animations: true,
  reducedMotion: false,
};

const themeReducer = (state, action) => {
  switch (action.type) {
    case 'SET_THEME':
      return {
        ...state,
        theme: action.payload,
        isDark: action.payload === 'dark' || 
               (action.payload === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches),
      };

    case 'TOGGLE_THEME':
      const newTheme = state.theme === 'dark' ? 'light' : 'dark';
      return {
        ...state,
        theme: newTheme,
        isDark: newTheme === 'dark',
      };

    case 'SET_ANIMATIONS':
      return {
        ...state,
        animations: action.payload,
      };

    case 'SET_REDUCED_MOTION':
      return {
        ...state,
        reducedMotion: action.payload,
        animations: action.payload ? false : state.animations,
      };

    case 'UPDATE_COLORS':
      return {
        ...state,
        colors: {
          ...state.colors,
          ...action.payload,
        },
      };

    case 'RESET_THEME':
      return initialState;

    default:
      return state;
  }
};

export const ThemeProvider = ({ children }) => {
  const [state, dispatch] = useReducer(themeReducer, initialState);

  // Initialize theme from localStorage and system preferences
  useEffect(() => {
    const savedTheme = localStorage.getItem('spotisync-theme');
    const savedAnimations = localStorage.getItem('spotisync-animations');
    
    // Check for reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    
    if (prefersReducedMotion) {
      dispatch({ type: 'SET_REDUCED_MOTION', payload: true });
    }
    
    if (savedTheme) {
      dispatch({ type: 'SET_THEME', payload: savedTheme });
    } else {
      // Use system preference if no saved theme
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      dispatch({ type: 'SET_THEME', payload: prefersDark ? 'dark' : 'light' });
    }
    
    if (savedAnimations !== null) {
      dispatch({ type: 'SET_ANIMATIONS', payload: savedAnimations === 'true' });
    }
  }, []);

  // Listen for system theme changes when using auto theme
  useEffect(() => {
    if (state.theme === 'auto') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = (e) => {
        dispatch({ type: 'SET_THEME', payload: 'auto' });
      };
      
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [state.theme]);

  // Apply theme to document
  useEffect(() => {
    const root = document.documentElement;
    
    if (state.isDark) {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }

    // Update CSS custom properties
    root.style.setProperty('--color-primary', state.colors.primary);
    root.style.setProperty('--color-secondary', state.colors.secondary);
    root.style.setProperty('--bg-primary', state.colors.background);
    root.style.setProperty('--bg-secondary', state.colors.surface);
    root.style.setProperty('--text-primary', state.colors.text);

    // Update meta theme-color
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', state.colors.primary);
    }
  }, [state.isDark, state.colors]);

  // Save preferences to localStorage
  useEffect(() => {
    localStorage.setItem('spotisync-theme', state.theme);
    localStorage.setItem('spotisync-animations', state.animations.toString());
  }, [state.theme, state.animations]);

  const setTheme = (theme) => {
    dispatch({ type: 'SET_THEME', payload: theme });
  };

  const toggleTheme = () => {
    dispatch({ type: 'TOGGLE_THEME' });
  };

  const setAnimations = (enabled) => {
    dispatch({ type: 'SET_ANIMATIONS', payload: enabled });
  };

  const updateColors = (colorUpdates) => {
    dispatch({ type: 'UPDATE_COLORS', payload: colorUpdates });
  };

  const resetTheme = () => {
    localStorage.removeItem('spotisync-theme');
    localStorage.removeItem('spotisync-animations');
    dispatch({ type: 'RESET_THEME' });
  };

  // Predefined color schemes
  const colorSchemes = {
    spotify: {
      primary: '#1db954',
      secondary: '#ff6b6b',
      background: '#0f0f0f',
      surface: '#1a1a1a',
      text: '#ffffff',
    },
    youtube: {
      primary: '#ff0000',
      secondary: '#ff6b6b',
      background: '#0f0f0f',
      surface: '#1a1a1a',
      text: '#ffffff',
    },
    purple: {
      primary: '#8b5cf6',
      secondary: '#f59e0b',
      background: '#0f0f0f',
      surface: '#1a1a1a',
      text: '#ffffff',
    },
    blue: {
      primary: '#3b82f6',
      secondary: '#10b981',
      background: '#0f0f0f',
      surface: '#1a1a1a',
      text: '#ffffff',
    },
  };

  const applyColorScheme = (schemeName) => {
    const scheme = colorSchemes[schemeName];
    if (scheme) {
      updateColors(scheme);
    }
  };

  // Theme utilities
  const getThemeClass = (lightClass, darkClass) => {
    return state.isDark ? darkClass : lightClass;
  };

  const getAnimationClass = (baseClass, animatedClass) => {
    return state.animations && !state.reducedMotion 
      ? `${baseClass} ${animatedClass}` 
      : baseClass;
  };

  const value = {
    // State
    ...state,
    
    // Actions
    setTheme,
    toggleTheme,
    setAnimations,
    updateColors,
    resetTheme,
    applyColorScheme,
    
    // Utilities
    getThemeClass,
    getAnimationClass,
    colorSchemes,
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useThemeContext = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeContext must be used within a ThemeProvider');
  }
  return context;
};