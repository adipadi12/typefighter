# How to Run TypeFighter

## Prerequisites

- Node.js (v20 or recommended v22+)
- npm, yarn, or pnpm

## Installation

1. **Install dependencies:**

```bash
npm install
```

or

```bash
yarn install
```

## Running the Project

### Development Mode

Start the Vite development server:

```bash
npm run dev
```

The app will be available at `http://localhost:5173/`

### Production Build

Build the project for production:

```bash
npm run build
```

The built files will be in the `dist/` directory.

### Preview Production Build

Preview the production build locally:

```bash
npm run preview
```

Available at `http://localhost:4173/`

## Project Structure

- `src/` - Source code
  - `app/` - React components (App.tsx, main menu, HUD, results)
  - `components/` - UI components
  - `game/` - Game logic (typing, combat)
  - `store/` - Zustand state management
  - `types/` - TypeScript type definitions
- `vite.config.ts` - Vite configuration
- `package.json` - Project dependencies and scripts

## Dependencies

Key dependencies:
- `react` and `react-dom` - UI framework
- `@react-three/fiber` and `@react-three/drei` - Three.js React integration
- `zustand` - State management
- `three` - 3D graphics library

## Troubleshooting

### Common Issues

1. **TypeScript errors during development:**
   - The project uses `tsc --noEmit` for type checking
   - Run `npx tsc --noEmit` to check for type errors

2. **Vite config warning about ESM:**
   - The config uses `configLoader: 'native'` which may show warnings
   - This is non-blocking and the app runs normally

3. **Port 5173 already in use:**
   - Kill any existing vite process: `pkill -f "vite dev"`
   - Or change the port in `vite.config.ts`

### Development Commands Reference

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Build for production |
| `npm run preview` | Preview production build |
| `npm test` | Run tests (currently: "Error: no test specified") |

## Project State

This is a typing fighter game built with React + Three.js + Vite. The game features:
- Two-player typing combat
- Stamina/health system
- Combo streaks
- WPM and accuracy tracking
- Parry/dodge/counter mechanics

The project was initialized with a git commit history showing the initial setup of all source files.