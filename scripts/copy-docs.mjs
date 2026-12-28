import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('dist/docs', { recursive: true });
cpSync('docs', 'dist/docs', { recursive: true });
cpSync('DEVELOPMENT-JOURNEY.html', 'dist/DEVELOPMENT-JOURNEY.html');
mkdirSync('dist/media', { recursive: true });
cpSync('media/night-court-playtest-final.png', 'dist/media/night-court-playtest-final.png');
