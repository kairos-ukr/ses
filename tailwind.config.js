// =====================================================================
//  K-CORE · Тема (кольори, шрифт, заокруглення, тіні)
//
//  Уся програма бере вигляд звідси. Назви кольорів звичні для Tailwind,
//  а значення — з дизайн-карти K-Core:
//    slate / gray    — текст, підписи, лінії, тло
//    indigo / blue   — дія та вибране
//    emerald / green — готово
//    amber / orange  — увага
//    rose / red      — ризик
//    violet / purple, sky / cyan / teal — додаткові позначки
//  Щоб змінити колір усюди, досить змінити його тут.
// =====================================================================

const ink = {
  50: '#f6f7fb', 100: '#eef0f6', 200: '#e1e5ee', 300: '#d2d9e6', 400: '#76849e',
  500: '#5f6d87', 600: '#4c5a74', 700: '#394660', 800: '#25314b', 900: '#202a44', 950: '#151d32',
};
const iris = {
  50: '#eff1ff', 100: '#e4e7fe', 200: '#c9cff5', 300: '#a9b2e6', 400: '#7f89d9',
  500: '#5f69cd', 600: '#4c55bd', 700: '#3b46ab', 800: '#323b91', 900: '#2b3373', 950: '#1d2350',
};
const pine = {
  50: '#e9f7f1', 100: '#d8f1e6', 200: '#b4dfd1', 300: '#8ccaba', 400: '#4fb099',
  500: '#2c9a86', 600: '#1c7f69', 700: '#18705a', 800: '#145e4c', 900: '#11493c', 950: '#0a2f27',
};
const gold = {
  50: '#fff6e5', 100: '#ffecca', 200: '#f2d9ad', 300: '#e8c07d', 400: '#e0a64c',
  500: '#cf8729', 600: '#ad6b1a', 700: '#8e5414', 800: '#774611', 900: '#5f3810', 950: '#3f2409',
};
const clay = {
  50: '#fff1ee', 100: '#ffe3de', 200: '#f3c6be', 300: '#e6a095', 400: '#d8796b',
  500: '#c85546', 600: '#b44035', 700: '#a0372d', 800: '#842f27', 900: '#6a2822', 950: '#401613',
};
const haze = {
  50: '#edf5fc', 100: '#dcebf9', 200: '#bdd8f0', 300: '#90bbe3', 400: '#5e98d0',
  500: '#427ebf', 600: '#35699f', 700: '#2d5a89', 800: '#284c72', 900: '#243f5d', 950: '#16283d',
};
const plum = {
  50: '#f4f1fd', 100: '#e9e4fa', 200: '#d4caf3', 300: '#b7a7e7', 400: '#957fd6',
  500: '#7860c2', 600: '#664eae', 700: '#563f95', 800: '#47367a', 900: '#3b2e64', 950: '#241b40',
};

module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        slate: ink, gray: ink, zinc: ink,
        indigo: iris, blue: iris, teal: iris,
        emerald: pine, green: pine,
        amber: gold, orange: gold, yellow: gold,
        rose: clay, red: clay,
        sky: haze, cyan: haze,
        violet: plum, purple: plum,
        canvas: { DEFAULT: '#f5f6fa', lane: '#e9edf4' },
        // Етапи об'єкта: колір колонки на дошці
        lane: {
          survey: '#507acc', project: '#7860c2', kit: '#247f91', buy: '#c28624',
          build: '#4065cf', launch: '#198469', papers: '#697891',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI Variable Text"', '"Segoe UI"', 'system-ui', '-apple-system', 'Roboto', 'Arial', 'sans-serif'],
      },
      // Спокійніші накреслення: заголовок тримається розміром, а не чорнотою
      fontWeight: { medium: '520', semibold: '590', bold: '650', extrabold: '680', black: '680' },
      borderRadius: { md: '7px', lg: '9px', xl: '13px', '2xl': '18px' },
      boxShadow: {
        sm: '0 1px 2px rgb(30 52 84 / .05)',
        DEFAULT: '0 1px 3px rgb(30 44 75 / .09)',
        md: '0 3px 9px rgb(42 56 97 / .08)',
        lg: '0 8px 26px rgb(32 49 90 / .11)',
        xl: '0 15px 50px rgb(20 33 67 / .15)',
        '2xl': '0 24px 80px rgb(17 32 67 / .20)',
      },
      screens: {
        // Телефон у альбомній орієнтації: низький екран — компактніші панелі
        short: { raw: '(max-height: 500px)' },
        // Невисокий ноутбук: меню стискається, щоб уміститись без гортання
        snug: { raw: '(max-height: 830px)' },
      },
    },
  },
  plugins: [],
}
