import path from 'node:path';
import { config, configWarnings } from './config.js';
import { createApp } from './app.js';
import { createTranslator } from './translate.js';

const translator = createTranslator(config);
const app = createApp({
  config,
  translator,
  clientDir: path.resolve(process.cwd(), 'dist/client'),
});

app.httpServer.listen(config.port, () => {
  console.log(`LIVEBRIDGE server listening on http://localhost:${config.port}`);
  console.log(`Translation provider: ${translator.name}`);
  if (config.publicUrl) console.log(`Public URL (QR codes): ${config.publicUrl}`);
  for (const w of configWarnings(config)) console.warn(`WARNING: ${w}`);
});

// Render (and most hosts) send SIGTERM before stopping the process: close sockets cleanly.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down`);
    void app.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
