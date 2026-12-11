import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function devSamplePlanPlugin(): Plugin {
  const samplePath = path.resolve(__dirname, 'plans_example', 'plan1.json');
  return {
    name: 'dev-sample-plan',
    configureServer(server) {
      server.middlewares.use('/__sample__/plan1.json', (req, res) => {
        if (!fs.existsSync(samplePath)) {
          res.statusCode = 404;
          res.end('Sample plan not found');
          return;
        }
        if (req.method === 'HEAD') {
          const stat = fs.statSync(samplePath);
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Content-Length', String(stat.size));
          res.statusCode = 200;
          res.end();
          return;
        }
        const stat = fs.statSync(samplePath);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Length', String(stat.size));
        fs.createReadStream(samplePath).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devSamplePlanPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  worker: {
    format: 'es',
  },
});
