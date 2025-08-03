# 🚀 Vercel Deployment Settings for CallSound Pro

## Vercel Configuration

When setting up your project on Vercel, use these exact settings:

### Build Settings
- **Framework Preset:** `Other`
- **Root Directory:** `./` (leave empty or use root)
- **Build Command:** `npm run build`
- **Output Directory:** `dist/public`
- **Install Command:** `npm install`

### Environment Variables
None needed - your app runs entirely in the browser!

## Step-by-Step Deployment

### Option 1: GitHub Integration (Recommended)
1. Push your code to GitHub
2. Go to vercel.com and sign in
3. Click "New Project"
4. Import your GitHub repository
5. Use the build settings above
6. Click "Deploy"

### Option 2: Vercel CLI
```bash
npm install -g vercel
vercel
# Follow the prompts with the settings above
```

## File Structure Vercel Expects
```
your-repo/
├── package.json          # Dependencies and scripts
├── client/              # Your React app source
├── server/              # Backend (ignored by Vercel)
└── dist/public/         # Built files (created by build)
    ├── index.html
    └── assets/
```

## Build Process Explained
1. `npm install` installs all dependencies
2. `npm run build` runs Vite build process
3. Output goes to `dist/public/` 
4. Vercel serves files from `dist/public/`

## Important Notes
- Your app will get a URL like: `https://your-app-name.vercel.app`
- HTTPS is automatic (required for microphone access)
- Voice recognition will work perfectly
- No server needed - it's completely browser-based

## Troubleshooting
If build fails, check:
- Node.js version (Vercel uses Node 18 by default)
- All dependencies in package.json
- Build command produces files in `dist/public/`

Your voice soundboard will work perfectly on Vercel!